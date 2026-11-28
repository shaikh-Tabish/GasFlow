import { Router, Response, NextFunction } from 'express';
import prisma from '../lib/prisma';
import { authenticate, AuthRequest } from '../middleware/auth';
import { requirePermission } from '../middleware/rbac';
import { createError } from '../middleware/errorHandler';
import { generateSequenceNumber } from '../lib/helpers';

const router = Router();
router.use(authenticate, requirePermission('view:deliveries'));

// GET /api/deliveries
router.get('/', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { status, assignedToId, customerId } = req.query;
    const where: Record<string, unknown> = {};
    if (status) where.status = String(status);
    if (assignedToId) where.assignedToId = String(assignedToId);
    if (customerId) where.customerId = String(customerId);

    // If role is DELIVERY, default to only their assigned deliveries unless admin/staff
    if (req.user!.role === 'DELIVERY') {
      where.assignedToId = req.user!.id;
    }

    const deliveries = await prisma.delivery.findMany({
      where,
      orderBy: { updatedAt: 'desc' },
      include: {
        order: { select: { id: true, orderNumber: true, totalAmount: true } },
        customer: { select: { id: true, businessName: true, phone: true, deliveryAddress: true } },
        assignedTo: { select: { id: true, name: true, phone: true } },
        items: { include: { product: { select: { id: true, name: true, sku: true } } } },
      },
    });
    res.json({ ok: true, data: deliveries });
  } catch (err) {
    next(err);
  }
});

// GET /api/deliveries/:id
router.get('/:id', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const delivery = await prisma.delivery.findUnique({
      where: { id: req.params.id },
      include: {
        order: true,
        customer: true,
        assignedTo: { select: { id: true, name: true, phone: true, role: true } },
        updatedBy: { select: { id: true, name: true } },
        items: { include: { product: true } },
      },
    });
    if (!delivery) return next(createError('Delivery not found.', 404, 'NOT_FOUND'));
    res.json({ ok: true, data: delivery });
  } catch (err) {
    next(err);
  }
});

// POST /api/deliveries — assign order to delivery driver
router.post('/', requirePermission('assign:deliveries'), async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { orderId, assignedToId, remarks } = req.body;

    if (!orderId || !assignedToId) {
      return next(createError('orderId and assignedToId are required.', 400, 'VALIDATION_ERROR'));
    }

    const order = await prisma.order.findUnique({
      where: { id: orderId },
      include: { items: true },
    });
    if (!order) return next(createError('Order not found.', 404, 'NOT_FOUND'));

    if (order.status !== 'CONFIRMED') {
      return next(createError(`Only CONFIRMED orders can be assigned for delivery (current status: ${order.status}).`, 400, 'INVALID_ORDER_STATUS'));
    }

    const driver = await prisma.user.findUnique({ where: { id: assignedToId } });
    if (!driver || !driver.isActive) {
      return next(createError('Delivery driver not found or inactive.', 404, 'NOT_FOUND'));
    }

    const count = await prisma.delivery.count();
    const deliveryNumber = generateSequenceNumber('DEL', count + 1);

    const delivery = await prisma.$transaction(async (tx) => {
      const del = await tx.delivery.create({
        data: {
          deliveryNumber,
          orderId,
          customerId: order.customerId,
          assignedToId,
          status: 'ASSIGNED',
          remarks: remarks ?? null,
          updatedById: req.user!.id,
          items: {
            create: order.items.map((it) => ({
              productId: it.productId,
              orderedQty: it.quantity,
              dispatchedQty: 0,
              deliveredFullQty: 0,
              returnedEmptyQty: 0,
            })),
          },
        },
        include: {
          order: true,
          customer: true,
          assignedTo: { select: { id: true, name: true, phone: true } },
          items: { include: { product: true } },
        },
      });

      await tx.order.update({
        where: { id: orderId },
        data: { status: 'ASSIGNED' },
      });

      return del;
    });

    res.status(201).json({ ok: true, data: delivery });
  } catch (err) {
    next(err);
  }
});

// PUT /api/deliveries/:id/dispatch — mark truck dispatched, deduct from stock
router.put('/:id/dispatch', requirePermission('dispatch:deliveries'), async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { id } = req.params;
    const { items: dispatchQuantities } = req.body; // optional: array of { productId, dispatchedQty }

    const delivery = await prisma.delivery.findUnique({
      where: { id },
      include: { items: true, order: true },
    });
    if (!delivery) return next(createError('Delivery not found.', 404, 'NOT_FOUND'));
    if (delivery.status !== 'ASSIGNED') {
      return next(createError(`Delivery cannot be dispatched from status ${delivery.status}.`, 400, 'INVALID_STATUS'));
    }

    await prisma.$transaction(async (tx) => {
      for (const item of delivery.items) {
        let dispatched = item.orderedQty;
        if (Array.isArray(dispatchQuantities)) {
          const match = dispatchQuantities.find((dq: { productId: string; dispatchedQty: number }) => dq.productId === item.productId);
          if (match && typeof match.dispatchedQty === 'number') {
            dispatched = match.dispatchedQty;
          }
        }

        const inv = await tx.inventoryItem.findUnique({ where: { productId: item.productId } });
        if (!inv) throw createError(`Inventory not found for product ${item.productId}.`, 404);

        if (inv.fullOnHand < dispatched) {
          throw createError(
            `Cannot dispatch: full stock on hand (${inv.fullOnHand}) is less than dispatch qty (${dispatched}).`,
            400,
            'INSUFFICIENT_STOCK'
          );
        }

        const newOnHand = inv.fullOnHand - dispatched;
        const newReserved = Math.max(0, inv.fullReserved - item.orderedQty);

        await tx.inventoryItem.update({
          where: { productId: item.productId },
          data: {
            fullOnHand: newOnHand,
            fullReserved: newReserved,
          },
        });

        await tx.deliveryItem.update({
          where: { id: item.id },
          data: { dispatchedQty: dispatched },
        });

        await tx.inventoryTransaction.create({
          data: {
            productId: item.productId,
            condition: 'FULL',
            transactionType: 'DISPATCH_OUT',
            quantityDelta: -dispatched,
            balanceAfter: newOnHand,
            referenceType: 'DELIVERY',
            referenceId: delivery.id,
            referenceCode: delivery.deliveryNumber,
            notes: `Dispatched on delivery ${delivery.deliveryNumber}`,
            performedById: req.user!.id,
          },
        });
      }

      await tx.delivery.update({
        where: { id },
        data: {
          status: 'DISPATCHED',
          dispatchedAt: new Date(),
          updatedById: req.user!.id,
        },
      });

      await tx.order.update({
        where: { id: delivery.orderId },
        data: { status: 'DISPATCHED' },
      });
    });

    const result = await prisma.delivery.findUnique({
      where: { id },
      include: {
        order: true,
        customer: true,
        assignedTo: { select: { id: true, name: true, phone: true } },
        items: { include: { product: true } },
      },
    });

    res.json({ ok: true, data: result });
  } catch (err) {
    next(err);
  }
});

// PUT /api/deliveries/:id/complete — reconcile stock and complete
router.put('/:id/complete', requirePermission('complete:deliveries'), async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { id } = req.params;
    const { outcome, remarks, items: itemOutcomes } = req.body;

    if (!outcome || !['DELIVERED', 'PARTIAL', 'FAILED'].includes(outcome)) {
      return next(createError('outcome must be DELIVERED, PARTIAL, or FAILED.', 400, 'VALIDATION_ERROR'));
    }

    const delivery = await prisma.delivery.findUnique({
      where: { id },
      include: { items: true, order: true },
    });
    if (!delivery) return next(createError('Delivery not found.', 404, 'NOT_FOUND'));
    if (delivery.status !== 'DISPATCHED') {
      return next(createError(`Only DISPATCHED deliveries can be completed (current: ${delivery.status}).`, 400, 'INVALID_STATUS'));
    }

    await prisma.$transaction(async (tx) => {
      for (const item of delivery.items) {
        let deliveredFull = item.dispatchedQty;
        let returnedEmpty = item.dispatchedQty;

        if (Array.isArray(itemOutcomes)) {
          const match = itemOutcomes.find((io: { productId: string }) => io.productId === item.productId);
          if (match) {
            deliveredFull = match.deliveredFullQty ?? (outcome === 'FAILED' ? 0 : item.dispatchedQty);
            returnedEmpty = match.returnedEmptyQty ?? 0;
          }
        } else if (outcome === 'FAILED') {
          deliveredFull = 0;
          returnedEmpty = 0;
        }

        const undeliveredFull = Math.max(0, item.dispatchedQty - deliveredFull);

        await tx.deliveryItem.update({
          where: { id: item.id },
          data: {
            deliveredFullQty: deliveredFull,
            returnedEmptyQty: returnedEmpty,
          },
        });

        const inv = await tx.inventoryItem.findUnique({ where: { productId: item.productId } });
        if (!inv) continue;

        let curFull = inv.fullOnHand;
        let curEmpty = inv.emptyOnHand;

        // BR-06: Return undelivered full cylinders back to full inventory
        if (undeliveredFull > 0) {
          curFull += undeliveredFull;
          await tx.inventoryTransaction.create({
            data: {
              productId: item.productId,
              condition: 'FULL',
              transactionType: 'RETURN_IN',
              quantityDelta: undeliveredFull,
              balanceAfter: curFull,
              referenceType: 'DELIVERY',
              referenceId: delivery.id,
              referenceCode: delivery.deliveryNumber,
              notes: `Undelivered full cylinders returned (${delivery.deliveryNumber})`,
              performedById: req.user!.id,
            },
          });
        }

        // Return empty cylinders to empty inventory
        if (returnedEmpty > 0) {
          curEmpty += returnedEmpty;
          await tx.inventoryTransaction.create({
            data: {
              productId: item.productId,
              condition: 'EMPTY',
              transactionType: 'RETURN_IN',
              quantityDelta: returnedEmpty,
              balanceAfter: curEmpty,
              referenceType: 'DELIVERY',
              referenceId: delivery.id,
              referenceCode: delivery.deliveryNumber,
              notes: `Empty cylinders returned on delivery (${delivery.deliveryNumber})`,
              performedById: req.user!.id,
            },
          });
        }

        await tx.inventoryItem.update({
          where: { productId: item.productId },
          data: {
            fullOnHand: curFull,
            emptyOnHand: curEmpty,
          },
        });
      }

      const newDeliveryStatus = outcome as 'DELIVERED' | 'PARTIAL' | 'FAILED';
      await tx.delivery.update({
        where: { id },
        data: {
          status: newDeliveryStatus,
          completedAt: new Date(),
          remarks: remarks ?? delivery.remarks,
          updatedById: req.user!.id,
        },
      });

      const orderStatusMap: Record<string, 'DELIVERED' | 'PARTIALLY_DELIVERED' | 'FAILED'> = {
        DELIVERED: 'DELIVERED',
        PARTIAL: 'PARTIALLY_DELIVERED',
        FAILED: 'FAILED',
      };

      await tx.order.update({
        where: { id: delivery.orderId },
        data: { status: orderStatusMap[outcome] },
      });
    });

    const result = await prisma.delivery.findUnique({
      where: { id },
      include: {
        order: true,
        customer: true,
        assignedTo: { select: { id: true, name: true, phone: true } },
        items: { include: { product: true } },
      },
    });

    res.json({ ok: true, data: result });
  } catch (err) {
    next(err);
  }
});

export default router;
