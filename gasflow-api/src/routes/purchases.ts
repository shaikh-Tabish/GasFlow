import { Router, Response, NextFunction } from 'express';
import prisma from '../lib/prisma';
import { authenticate, AuthRequest } from '../middleware/auth';
import { requirePermission } from '../middleware/rbac';
import { createError } from '../middleware/errorHandler';
import { generateSequenceNumber } from '../lib/helpers';

const router = Router();
router.use(authenticate, requirePermission('view:purchases'));

// GET /api/purchases
router.get('/', async (_req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const purchases = await prisma.purchase.findMany({
      orderBy: { createdAt: 'desc' },
      include: {
        supplier: { select: { id: true, name: true } },
        createdBy: { select: { id: true, name: true } },
        items: { include: { product: { select: { id: true, name: true, sku: true } } } },
      },
    });
    res.json({ ok: true, data: purchases });
  } catch (err) {
    next(err);
  }
});

// GET /api/purchases/:id
router.get('/:id', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const purchase = await prisma.purchase.findUnique({
      where: { id: req.params.id },
      include: {
        supplier: true,
        createdBy: { select: { id: true, name: true } },
        items: { include: { product: true } },
      },
    });
    if (!purchase) return next(createError('Purchase not found.', 404, 'NOT_FOUND'));
    res.json({ ok: true, data: purchase });
  } catch (err) {
    next(err);
  }
});

// POST /api/purchases — create (optionally confirm immediately)
router.post('/', requirePermission('create:purchases'), async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { supplierId, purchaseDate, items, notes, confirmNow } = req.body;

    if (!supplierId || !purchaseDate || !Array.isArray(items) || items.length === 0) {
      return next(createError('supplierId, purchaseDate, items[] are required.', 400, 'VALIDATION_ERROR'));
    }

    const supplier = await prisma.supplier.findUnique({ where: { id: supplierId } });
    if (!supplier) return next(createError('Supplier not found.', 404, 'NOT_FOUND'));

    // Validate items
    for (const item of items) {
      if (!item.productId || !item.quantity || item.quantity < 1 || !item.unitCost) {
        return next(createError('Each item needs productId, quantity (≥1), unitCost.', 400, 'VALIDATION_ERROR'));
      }
    }

    const totalAmount = items.reduce(
      (sum: number, it: { quantity: number; unitCost: number }) => sum + it.quantity * it.unitCost,
      0
    );

    // Count purchases for sequence number
    const count = await prisma.purchase.count();
    const purchaseNumber = generateSequenceNumber('PO', count + 1);

    const purchase = await prisma.purchase.create({
      data: {
        purchaseNumber,
        supplierId,
        purchaseDate: new Date(purchaseDate),
        totalAmount,
        notes: notes ?? null,
        status: 'DRAFT',
        createdById: req.user!.id,
        items: {
          create: items.map((it: { productId: string; quantity: number; unitCost: number }) => ({
            productId: it.productId,
            quantity: it.quantity,
            unitCost: it.unitCost,
            lineTotal: it.quantity * it.unitCost,
          })),
        },
      },
      include: {
        supplier: { select: { id: true, name: true } },
        items: { include: { product: { select: { id: true, name: true, sku: true } } } },
      },
    });

    // If confirmNow flag is set, trigger confirmation inline
    if (confirmNow) {
      await confirmPurchase(purchase.id, req.user!.id);
    }

    const result = await prisma.purchase.findUnique({
      where: { id: purchase.id },
      include: {
        supplier: { select: { id: true, name: true } },
        items: { include: { product: { select: { id: true, name: true, sku: true } } } },
      },
    });

    res.status(201).json({ ok: true, data: result });
  } catch (err) {
    next(err);
  }
});

// PUT /api/purchases/:id/confirm — idempotent
router.put('/:id/confirm', requirePermission('confirm:purchases'), async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { id } = req.params;
    const purchase = await prisma.purchase.findUnique({
      where: { id },
      include: { items: true },
    });
    if (!purchase) return next(createError('Purchase not found.', 404, 'NOT_FOUND'));
    if (purchase.status === 'CONFIRMED') {
      return next(createError('Purchase is already confirmed (idempotent).', 409, 'ALREADY_CONFIRMED'));
    }

    await confirmPurchase(id, req.user!.id);

    const result = await prisma.purchase.findUnique({
      where: { id },
      include: {
        supplier: { select: { id: true, name: true } },
        items: { include: { product: { select: { id: true, name: true, sku: true } } } },
      },
    });
    res.json({ ok: true, data: result });
  } catch (err) {
    next(err);
  }
});

// Shared confirm logic (BR-04: idempotent purchase confirmation)
async function confirmPurchase(purchaseId: string, userId: string) {
  const purchase = await prisma.purchase.findUnique({
    where: { id: purchaseId },
    include: { items: true },
  });
  if (!purchase || purchase.status === 'CONFIRMED') return;

  await prisma.$transaction(async (tx) => {
    // Update purchase status
    await tx.purchase.update({
      where: { id: purchaseId },
      data: { status: 'CONFIRMED', confirmedAt: new Date() },
    });

    // Update inventory and write transactions for each item
    for (const item of purchase.items) {
      const inv = await tx.inventoryItem.findUnique({ where: { productId: item.productId } });
      if (!inv) continue;

      const newBalance = inv.fullOnHand + item.quantity;
      await tx.inventoryItem.update({
        where: { productId: item.productId },
        data: { fullOnHand: newBalance },
      });

      await tx.inventoryTransaction.create({
        data: {
          productId: item.productId,
          condition: 'FULL',
          transactionType: 'PURCHASE_IN',
          quantityDelta: item.quantity,
          balanceAfter: newBalance,
          referenceType: 'PURCHASE',
          referenceId: purchaseId,
          referenceCode: purchase.purchaseNumber,
          notes: `Purchase confirmed: ${purchase.purchaseNumber}`,
          performedById: userId,
        },
      });
    }
  });
}

export default router;
