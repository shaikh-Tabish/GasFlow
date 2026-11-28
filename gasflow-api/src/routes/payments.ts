import { Router, Response, NextFunction } from 'express';
import prisma from '../lib/prisma';
import { authenticate, AuthRequest } from '../middleware/auth';
import { requirePermission } from '../middleware/rbac';
import { createError } from '../middleware/errorHandler';
import { generateSequenceNumber } from '../lib/helpers';
import { PaymentMethod } from '@prisma/client';

const router = Router();
router.use(authenticate, requirePermission('record:payments'));

// GET /api/payments
router.get('/', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { invoiceId, customerId, method, status } = req.query;
    const where: Record<string, unknown> = {};
    if (invoiceId) where.invoiceId = String(invoiceId);
    if (customerId) where.customerId = String(customerId);
    if (method) where.method = method as PaymentMethod;
    if (status) where.status = String(status);

    const payments = await prisma.payment.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      include: {
        customer: { select: { id: true, businessName: true } },
        invoice: { select: { id: true, invoiceNumber: true, totalAmount: true, status: true } },
        recordedBy: { select: { id: true, name: true } },
      },
    });
    res.json({ ok: true, data: payments });
  } catch (err) {
    next(err);
  }
});

// GET /api/payments/:id
router.get('/:id', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const payment = await prisma.payment.findUnique({
      where: { id: req.params.id },
      include: {
        customer: true,
        invoice: { include: { items: true } },
        recordedBy: { select: { id: true, name: true } },
      },
    });
    if (!payment) return next(createError('Payment not found.', 404, 'NOT_FOUND'));
    res.json({ ok: true, data: payment });
  } catch (err) {
    next(err);
  }
});

// POST /api/payments — record payment with idempotency & overpayment guardrails
router.post('/', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { invoiceId, amount, paymentDate, method, referenceNo, idempotencyKey } = req.body;

    if (!invoiceId || amount === undefined || !paymentDate || !method) {
      return next(createError('invoiceId, amount, paymentDate, method are required.', 400, 'VALIDATION_ERROR'));
    }

    const payAmount = parseFloat(String(amount));
    if (isNaN(payAmount) || payAmount <= 0) {
      return next(createError('Payment amount must be greater than zero.', 400, 'INVALID_AMOUNT'));
    }

    const validMethods: PaymentMethod[] = ['CASH', 'BANK_TRANSFER', 'UPI', 'CHEQUE', 'OTHER'];
    if (!validMethods.includes(method)) {
      return next(createError(`method must be one of: ${validMethods.join(', ')}`, 400, 'VALIDATION_ERROR'));
    }

    // Auto-generate or use supplied idempotencyKey (BR-09)
    const effectiveKey = idempotencyKey
      ? String(idempotencyKey)
      : `pay-auto-${invoiceId}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

    // Check duplicate idempotency key
    const existingKey = await prisma.payment.findUnique({ where: { idempotencyKey: effectiveKey } });
    if (existingKey) {
      return next(createError('A payment with this idempotency key has already been processed.', 409, 'DUPLICATE_PAYMENT'));
    }

    // Check duplicate reference number if provided
    if (referenceNo && String(referenceNo).trim() !== '') {
      const existingRef = await prisma.payment.findFirst({
        where: {
          invoiceId,
          referenceNo: String(referenceNo).trim(),
          status: 'VALID',
        },
      });
      if (existingRef) {
        return next(createError(`Payment with reference '${referenceNo}' already exists for this invoice.`, 409, 'DUPLICATE_REFERENCE'));
      }
    }

    const invoice = await prisma.invoice.findUnique({ where: { id: invoiceId } });
    if (!invoice) return next(createError('Invoice not found.', 404, 'NOT_FOUND'));
    if (invoice.status === 'VOID') {
      return next(createError('Cannot apply payment to a voided invoice.', 400, 'INVOICE_VOID'));
    }
    if (invoice.status === 'PAID') {
      return next(createError('Invoice is already fully paid.', 400, 'ALREADY_PAID'));
    }

    // BR-08: Overpayment guardrail
    if (payAmount > invoice.outstandingBalance) {
      return next(createError(
        `Payment amount (₹${payAmount}) exceeds invoice outstanding balance (₹${invoice.outstandingBalance}).`,
        400,
        'OVERPAYMENT_BLOCKED'
      ));
    }

    const count = await prisma.payment.count();
    const paymentNumber = generateSequenceNumber('PAY', count + 1);

    const payment = await prisma.$transaction(async (tx) => {
      const p = await tx.payment.create({
        data: {
          paymentNumber,
          invoiceId,
          customerId: invoice.customerId,
          amount: payAmount,
          paymentDate: new Date(paymentDate),
          method: method as PaymentMethod,
          referenceNo: referenceNo ? String(referenceNo).trim() : '',
          idempotencyKey: effectiveKey,
          status: 'VALID',
          recordedById: req.user!.id,
        },
        include: {
          invoice: true,
          customer: true,
          recordedBy: { select: { id: true, name: true } },
        },
      });

      const newPaid = invoice.paidAmount + payAmount;
      const newOutstanding = Math.max(0, invoice.totalAmount - newPaid);
      const newStatus = newOutstanding <= 0 ? 'PAID' : 'PARTIALLY_PAID';

      await tx.invoice.update({
        where: { id: invoiceId },
        data: {
          paidAmount: newPaid,
          outstandingBalance: newOutstanding,
          status: newStatus,
        },
      });

      return p;
    });

    res.status(201).json({ ok: true, data: payment });
  } catch (err) {
    next(err);
  }
});

// POST /api/payments/:id/void — void payment (ADMIN only, BR-10)
router.post('/:id/void', requirePermission('void:payments'), async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { id } = req.params;
    const { voidReason } = req.body;

    const payment = await prisma.payment.findUnique({
      where: { id },
      include: { invoice: true },
    });
    if (!payment) return next(createError('Payment not found.', 404, 'NOT_FOUND'));
    if (payment.status === 'VOIDED') {
      return next(createError('Payment is already voided.', 400, 'ALREADY_VOIDED'));
    }

    const updated = await prisma.$transaction(async (tx) => {
      const p = await tx.payment.update({
        where: { id },
        data: {
          status: 'VOIDED',
          voidReason: voidReason ?? 'Voided by administrator',
        },
      });

      // Restore invoice balances
      const inv = payment.invoice;
      const restoredPaid = Math.max(0, inv.paidAmount - payment.amount);
      const restoredOutstanding = Math.min(inv.totalAmount, inv.outstandingBalance + payment.amount);
      const restoredStatus = restoredPaid <= 0 ? 'UNPAID' : 'PARTIALLY_PAID';

      await tx.invoice.update({
        where: { id: inv.id },
        data: {
          paidAmount: restoredPaid,
          outstandingBalance: restoredOutstanding,
          status: restoredStatus,
        },
      });

      return p;
    });

    res.json({ ok: true, data: updated });
  } catch (err) {
    next(err);
  }
});

export default router;
