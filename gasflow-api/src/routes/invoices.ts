import { Router, Response, NextFunction } from 'express';
import prisma from '../lib/prisma';
import { authenticate, AuthRequest } from '../middleware/auth';
import { requirePermission } from '../middleware/rbac';
import { createError } from '../middleware/errorHandler';
import { generateSequenceNumber, daysAhead } from '../lib/helpers';

const router = Router();
router.use(authenticate, requirePermission('view:invoices'));

// GET /api/invoices
router.get('/', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { status, customerId, orderId } = req.query;
    const where: Record<string, unknown> = {};
    if (status) where.status = String(status);
    if (customerId) where.customerId = String(customerId);
    if (orderId) where.orderId = String(orderId);

    const invoices = await prisma.invoice.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      include: {
        customer: { select: { id: true, businessName: true, phone: true, deliveryAddress: true } },
        order: { select: { id: true, orderNumber: true, totalAmount: true } },
        createdBy: { select: { id: true, name: true } },
        items: { include: { product: { select: { id: true, name: true, sku: true } } } },
        payments: { where: { status: 'VALID' } },
      },
    });
    res.json({ ok: true, data: invoices });
  } catch (err) {
    next(err);
  }
});

// GET /api/invoices/:id
router.get('/:id', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const invoice = await prisma.invoice.findUnique({
      where: { id: req.params.id },
      include: {
        customer: true,
        order: { include: { items: { include: { product: true } } } },
        createdBy: { select: { id: true, name: true } },
        items: { include: { product: true } },
        payments: { orderBy: { createdAt: 'desc' } },
      },
    });
    if (!invoice) return next(createError('Invoice not found.', 404, 'NOT_FOUND'));
    res.json({ ok: true, data: invoice });
  } catch (err) {
    next(err);
  }
});

// POST /api/invoices — generate invoice from order
router.post('/', requirePermission('create:invoices'), async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { orderId, dueDate, items: itemOverrides } = req.body;

    if (!orderId) {
      return next(createError('orderId is required.', 400, 'VALIDATION_ERROR'));
    }

    const order = await prisma.order.findUnique({
      where: { id: orderId },
      include: {
        items: { include: { product: true } },
        deliveries: { include: { items: true }, orderBy: { assignedAt: 'desc' } },
      },
    });
    if (!order) return next(createError('Order not found.', 404, 'NOT_FOUND'));

    // BR-07: Unique active invoice per order
    const existingActiveInvoice = await prisma.invoice.findFirst({
      where: { orderId, status: { not: 'VOID' } },
    });
    if (existingActiveInvoice) {
      return next(createError(
        `An active invoice (${existingActiveInvoice.invoiceNumber}) already exists for order ${order.orderNumber}.`,
        409,
        'INVOICE_EXISTS'
      ));
    }

    // Determine invoice items: if delivery exists, bill based on delivered quantity
    const latestDelivery = order.deliveries[0];
    let invoiceItemsData: Array<{ productId: string; quantity: number; unitPrice: number; lineTotal: number }> = [];

    if (Array.isArray(itemOverrides) && itemOverrides.length > 0) {
      invoiceItemsData = itemOverrides.map((io: { productId: string; quantity: number; unitPrice: number }) => ({
        productId: io.productId,
        quantity: io.quantity,
        unitPrice: io.unitPrice,
        lineTotal: io.quantity * io.unitPrice,
      }));
    } else if (latestDelivery && latestDelivery.items.length > 0) {
      for (const dItem of latestDelivery.items) {
        const oItem = order.items.find((oi) => oi.productId === dItem.productId);
        const unitPrice = oItem ? oItem.unitPriceSnapshot : 0;
        const qty = dItem.deliveredFullQty > 0 ? dItem.deliveredFullQty : dItem.orderedQty;
        invoiceItemsData.push({
          productId: dItem.productId,
          quantity: qty,
          unitPrice,
          lineTotal: qty * unitPrice,
        });
      }
    } else {
      invoiceItemsData = order.items.map((oi) => ({
        productId: oi.productId,
        quantity: oi.quantity,
        unitPrice: oi.unitPriceSnapshot,
        lineTotal: oi.lineTotal,
      }));
    }

    const totalAmount = invoiceItemsData.reduce((s, it) => s + it.lineTotal, 0);
    const count = await prisma.invoice.count();
    const invoiceNumber = generateSequenceNumber('INV', count + 1);

    const calculatedDueDate = dueDate ? new Date(dueDate) : new Date(daysAhead(15));

    const invoice = await prisma.invoice.create({
      data: {
        invoiceNumber,
        orderId,
        customerId: order.customerId,
        issueDate: new Date(),
        dueDate: calculatedDueDate,
        totalAmount,
        paidAmount: 0,
        outstandingBalance: totalAmount,
        status: 'UNPAID',
        createdById: req.user!.id,
        items: {
          create: invoiceItemsData,
        },
      },
      include: {
        customer: true,
        order: true,
        items: { include: { product: true } },
      },
    });

    res.status(201).json({ ok: true, data: invoice });
  } catch (err) {
    next(err);
  }
});

// POST /api/invoices/:id/void — void invoice (ADMIN only, BR-10)
router.post('/:id/void', requirePermission('void:payments'), async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { id } = req.params;
    const { voidReason } = req.body;

    const invoice = await prisma.invoice.findUnique({
      where: { id },
      include: { payments: { where: { status: 'VALID' } } },
    });
    if (!invoice) return next(createError('Invoice not found.', 404, 'NOT_FOUND'));

    if (invoice.status === 'VOID') {
      return next(createError('Invoice is already voided.', 400, 'ALREADY_VOID'));
    }

    if (invoice.paidAmount > 0 || invoice.payments.length > 0) {
      return next(createError(
        `Cannot void invoice with active payments (paid: ${invoice.paidAmount}). Void payments first.`,
        400,
        'HAS_PAYMENTS'
      ));
    }

    const updated = await prisma.invoice.update({
      where: { id },
      data: {
        status: 'VOID',
        voidReason: voidReason ?? 'Voided by administrator',
        outstandingBalance: 0,
      },
      include: { customer: true, order: true },
    });

    res.json({ ok: true, data: updated });
  } catch (err) {
    next(err);
  }
});

export default router;
