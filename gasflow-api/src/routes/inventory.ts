import { Router, Response, NextFunction } from 'express';
import prisma from '../lib/prisma';
import { authenticate, AuthRequest } from '../middleware/auth';
import { requirePermission } from '../middleware/rbac';
import { createError } from '../middleware/errorHandler';

const router = Router();
router.use(authenticate, requirePermission('view:inventory'));

// GET /api/inventory — current stock balances
router.get('/', async (_req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const items = await prisma.inventoryItem.findMany({
      include: {
        product: { select: { id: true, name: true, sku: true, capacityKg: true, category: true, isActive: true } },
      },
    });
    res.json({ ok: true, data: items });
  } catch (err) {
    next(err);
  }
});

// GET /api/inventory/transactions — audit trail
router.get('/transactions', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { productId, referenceType, limit = '100' } = req.query;
    const where: Record<string, unknown> = {};
    if (productId) where.productId = String(productId);
    if (referenceType) where.referenceType = String(referenceType);

    const txs = await prisma.inventoryTransaction.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: parseInt(String(limit)),
      include: {
        product: { select: { id: true, name: true, sku: true } },
        performedBy: { select: { id: true, name: true } },
      },
    });
    res.json({ ok: true, data: txs });
  } catch (err) {
    next(err);
  }
});

// POST /api/inventory/adjust — manual adjustment (ADMIN only)
router.post('/adjust', requirePermission('adjust:inventory'), async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { productId, condition, quantityDelta, notes } = req.body;

    if (!productId || !condition || quantityDelta === undefined) {
      return next(createError('productId, condition (FULL|EMPTY), quantityDelta are required.', 400, 'VALIDATION_ERROR'));
    }
    if (!['FULL', 'EMPTY'].includes(condition)) {
      return next(createError('condition must be FULL or EMPTY.', 400, 'VALIDATION_ERROR'));
    }

    const inv = await prisma.inventoryItem.findUnique({ where: { productId } });
    if (!inv) return next(createError('Inventory item not found.', 404, 'NOT_FOUND'));

    const delta = parseInt(String(quantityDelta));
    const field = condition === 'FULL' ? 'fullOnHand' : 'emptyOnHand';
    const current = condition === 'FULL' ? inv.fullOnHand : inv.emptyOnHand;
    const newBalance = current + delta;

    // BR-01: Non-negative guardrail
    if (newBalance < 0) {
      return next(createError(
        `Adjustment would result in negative ${condition} stock (current: ${current}, delta: ${delta}).`,
        400,
        'NEGATIVE_STOCK'
      ));
    }

    // Additional guard: cannot reduce below reserved for FULL stock
    if (condition === 'FULL' && newBalance < inv.fullReserved) {
      return next(createError(
        `Adjustment would put available stock below reserved quantity (reserved: ${inv.fullReserved}).`,
        400,
        'BELOW_RESERVED'
      ));
    }

    await prisma.$transaction(async (tx) => {
      await tx.inventoryItem.update({
        where: { productId },
        data: { [field]: newBalance },
      });

      await tx.inventoryTransaction.create({
        data: {
          productId,
          condition: condition as 'FULL' | 'EMPTY',
          transactionType: 'ADJUSTMENT',
          quantityDelta: delta,
          balanceAfter: newBalance,
          referenceType: 'MANUAL',
          referenceId: productId,
          referenceCode: 'ADJ',
          notes: notes ? String(notes) : 'Manual adjustment',
          performedById: req.user!.id,
        },
      });
    });

    const updated = await prisma.inventoryItem.findUnique({
      where: { productId },
      include: { product: { select: { id: true, name: true, sku: true } } },
    });

    res.json({ ok: true, data: updated });
  } catch (err) {
    next(err);
  }
});

export default router;
