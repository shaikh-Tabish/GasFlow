import { Router, Response, NextFunction } from 'express';
import prisma from '../lib/prisma';
import { authenticate, AuthRequest } from '../middleware/auth';
import { requirePermission } from '../middleware/rbac';
import { createError } from '../middleware/errorHandler';
import { generateSequenceNumber } from '../lib/helpers';

const router = Router();
router.use(authenticate, requirePermission('view:orders'));

// GET /api/orders
router.get('/', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { status, customerId } = req.query;
    const where: Record<string, unknown> = {};
    if (status) where.status = String(status);
    if (customerId) where.customerId = String(customerId);

    const orders = await prisma.order.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      include: {
        customer: { select: { id: true, businessName: true, phone: true, deliveryAddress: true } },
        createdBy: { select: { id: true, name: true } },
        items: { include: { product: { select: { id: true, name: true, sku: true } } } },
      },
    });
    res.json({ ok: true, data: orders });
  } catch (err) {
    next(err);
  }
});

// GET /api/orders/:id
router.get('/:id', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const order = await prisma.order.findUnique({
      where: { id: req.params.id },
      include: {
        customer: true,
        createdBy: { select: { id: true, name: true } },
        items: { include: { product: true } },
        deliveries: true,
        invoices: true,
      },
    });
    if (!order) return next(createError('Order not found.', 404, 'NOT_FOUND'));
    res.json({ ok: true, data: order });
  } catch (err) {
    next(err);
  }
});

// POST /api/orders — create with stock validation
router.post('/', requirePermission('create:orders'), async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { customerId, items, notes } = req.body;

    if (!customerId || !Array.isArray(items) || items.length === 0) {
      return next(createError('customerId, items[] are required.', 400, 'VALIDATION_ERROR'));
    }

    const customer = await prisma.customer.findUnique({ where: { id: customerId } });
    if (!customer || !customer.isActive) {
      return next(createError('Customer not found or inactive.', 404, 'NOT_FOUND'));
    }

    // Validate stock availability for each item (BR-01)
    const orderItems: Array<{ productId: string; quantity: number; unitPriceSnapshot: number; lineTotal: number }> = [];

    for (const item of items) {
      if (!item.productId || !item.quantity || item.quantity < 1) {
        return next(createError('Each item needs productId and quantity (≥1).', 400, 'VALIDATION_ERROR'));
      }

      const product = await prisma.product.findUnique({
        where: { id: item.productId },
        include: { inventory: true },
      });
      if (!product || !product.isActive) {
        return next(createError(`Product ${item.productId} not found or inactive.`, 404, 'NOT_FOUND'));
      }
      if (!product.inventory) {
        return next(createError(`No inventory record for product ${product.name}.`, 400, 'NO_INVENTORY'));
      }

      const available = product.inventory.fullOnHand - product.inventory.fullReserved;
      if (available < item.quantity) {
        return next(createError(
          `Insufficient stock for ${product.name}: available ${available}, requested ${item.quantity}.`,
          400,
          'INSUFFICIENT_STOCK'
        ));
      }

      // BR-02: Snapshot selling price at time of order
      const unitPrice = item.unitPriceOverride ?? product.sellingPrice;
      orderItems.push({
        productId: item.productId,
        quantity: item.quantity,
        unitPriceSnapshot: unitPrice,
        lineTotal: item.quantity * unitPrice,
      });
    }

    const totalAmount = orderItems.reduce((s, i) => s + i.lineTotal, 0);
    const count = await prisma.order.count();
    const orderNumber = generateSequenceNumber('ORD', count + 1);

    const order = await prisma.order.create({
      data: {
        orderNumber,
        customerId,
        totalAmount,
        notes: notes ?? null,
        status: 'PENDING',
        createdById: req.user!.id,
        items: { create: orderItems },
      },
      include: {
        customer: { select: { id: true, businessName: true } },
        items: { include: { product: { select: { id: true, name: true, sku: true } } } },
      },
    });

    res.status(201).json({ ok: true, data: order });
  } catch (err) {
    next(err);
  }
});

// PUT /api/orders/:id/confirm — reserve stock
router.put('/:id/confirm', requirePermission('create:orders'), async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { id } = req.params;
    const order = await prisma.order.findUnique({
      where: { id },
      include: { items: true },
    });
    if (!order) return next(createError('Order not found.', 404, 'NOT_FOUND'));
    if (order.status !== 'PENDING') {
      return next(createError(`Cannot confirm order with status ${order.status}.`, 400, 'INVALID_STATUS'));
    }

    await prisma.$transaction(async (tx) => {
      await tx.order.update({ where: { id }, data: { status: 'CONFIRMED' } });

      for (const item of order.items) {
        const inv = await tx.inventoryItem.findUnique({ where: { productId: item.productId } });
        if (!inv) continue;

        const available = inv.fullOnHand - inv.fullReserved;
        if (available < item.quantity) {
          throw createError(
            `Stock no longer sufficient for product ${item.productId}: available ${available}, needed ${item.quantity}.`,
            400,
            'INSUFFICIENT_STOCK'
          );
        }

        const newReserved = inv.fullReserved + item.quantity;
        await tx.inventoryItem.update({
          where: { productId: item.productId },
          data: { fullReserved: newReserved },
        });

        await tx.inventoryTransaction.create({
          data: {
            productId: item.productId,
            condition: 'FULL',
            transactionType: 'RESERVE',
            quantityDelta: item.quantity,
            balanceAfter: inv.fullOnHand,
            referenceType: 'ORDER',
            referenceId: id,
            referenceCode: order.orderNumber,
            notes: `Stock reserved for order ${order.orderNumber}`,
            performedById: req.user!.id,
          },
        });
      }
    });

    const result = await prisma.order.findUnique({
      where: { id },
      include: { items: { include: { product: { select: { id: true, name: true, sku: true } } } } },
    });
    res.json({ ok: true, data: result });
  } catch (err) {
    next(err);
  }
});

// PUT /api/orders/:id/cancel — release reserved stock (BR-05)
router.put('/:id/cancel', requirePermission('cancel:orders'), async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { id } = req.params;
    const { cancelReason } = req.body;
    const order = await prisma.order.findUnique({
      where: { id },
      include: { items: true },
    });
    if (!order) return next(createError('Order not found.', 404, 'NOT_FOUND'));

    const cancellableStatuses = ['PENDING', 'CONFIRMED'];
    if (!cancellableStatuses.includes(order.status)) {
      return next(createError(`Cannot cancel order with status ${order.status}.`, 400, 'INVALID_STATUS'));
    }

    await prisma.$transaction(async (tx) => {
      await tx.order.update({
        where: { id },
        data: { status: 'CANCELLED', cancelReason: cancelReason ?? 'Cancelled', cancelledAt: new Date() },
      });

      // Release reserved stock only if order was confirmed
      if (order.status === 'CONFIRMED') {
        for (const item of order.items) {
          const inv = await tx.inventoryItem.findUnique({ where: { productId: item.productId } });
          if (!inv) continue;

          const newReserved = Math.max(0, inv.fullReserved - item.quantity);
          await tx.inventoryItem.update({
            where: { productId: item.productId },
            data: { fullReserved: newReserved },
          });

          await tx.inventoryTransaction.create({
            data: {
              productId: item.productId,
              condition: 'FULL',
              transactionType: 'RELEASE',
              quantityDelta: -item.quantity,
              balanceAfter: inv.fullOnHand,
              referenceType: 'ORDER',
              referenceId: id,
              referenceCode: order.orderNumber,
              notes: `Stock released on cancel: ${order.orderNumber}`,
              performedById: req.user!.id,
            },
          });
        }
      }
    });

    const result = await prisma.order.findUnique({ where: { id } });
    res.json({ ok: true, data: result });
  } catch (err) {
    next(err);
  }
});

export default router;
