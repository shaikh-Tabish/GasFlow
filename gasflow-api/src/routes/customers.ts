import { Router, Response, NextFunction } from 'express';
import prisma from '../lib/prisma';
import { authenticate, AuthRequest } from '../middleware/auth';
import { requirePermission } from '../middleware/rbac';
import { createError } from '../middleware/errorHandler';
import { CustomerCategory } from '@prisma/client';

const router = Router();
router.use(authenticate, requirePermission('view:customers'));

// GET /api/customers
router.get('/', async (_req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const customers = await prisma.customer.findMany({
      orderBy: { businessName: 'asc' },
      include: {
        _count: { select: { orders: true } },
        invoices: {
          where: { status: { not: 'VOID' } },
          select: { outstandingBalance: true },
        },
      },
    });

    const data = customers.map((c) => ({
      ...c,
      outstandingBalance: c.invoices.reduce((sum, inv) => sum + inv.outstandingBalance, 0),
      orderCount: c._count.orders,
      invoices: undefined,
      _count: undefined,
    }));

    res.json({ ok: true, data });
  } catch (err) {
    next(err);
  }
});

// GET /api/customers/:id
router.get('/:id', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const customer = await prisma.customer.findUnique({
      where: { id: req.params.id },
      include: {
        orders: { orderBy: { createdAt: 'desc' }, take: 10 },
        invoices: { orderBy: { createdAt: 'desc' }, take: 10 },
        payments: { orderBy: { createdAt: 'desc' }, take: 10 },
      },
    });
    if (!customer) return next(createError('Customer not found.', 404, 'NOT_FOUND'));
    res.json({ ok: true, data: customer });
  } catch (err) {
    next(err);
  }
});

// POST /api/customers
router.post('/', requirePermission('edit:customers'), async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { businessName, contactPerson, phone, deliveryAddress, customerType } = req.body;
    if (!businessName || !contactPerson || !phone || !deliveryAddress || !customerType) {
      return next(createError('businessName, contactPerson, phone, deliveryAddress, customerType are required.', 400, 'VALIDATION_ERROR'));
    }
    const validTypes: CustomerCategory[] = ['RESTAURANT', 'HOTEL', 'CATERING', 'BAKERY', 'INDUSTRIAL', 'COMMERCIAL'];
    if (!validTypes.includes(customerType)) {
      return next(createError(`customerType must be one of: ${validTypes.join(', ')}`, 400, 'VALIDATION_ERROR'));
    }
    const customer = await prisma.customer.create({
      data: { businessName, contactPerson, phone, deliveryAddress, customerType },
    });
    res.status(201).json({ ok: true, data: customer });
  } catch (err) {
    next(err);
  }
});

// PUT /api/customers/:id
router.put('/:id', requirePermission('edit:customers'), async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { id } = req.params;
    const existing = await prisma.customer.findUnique({ where: { id } });
    if (!existing) return next(createError('Customer not found.', 404, 'NOT_FOUND'));

    const { businessName, contactPerson, phone, deliveryAddress, customerType, isActive } = req.body;
    const data: Record<string, unknown> = {};
    if (businessName !== undefined) data.businessName = String(businessName).trim();
    if (contactPerson !== undefined) data.contactPerson = String(contactPerson).trim();
    if (phone !== undefined) data.phone = String(phone).trim();
    if (deliveryAddress !== undefined) data.deliveryAddress = String(deliveryAddress).trim();
    if (customerType !== undefined) data.customerType = customerType as CustomerCategory;
    if (isActive !== undefined) data.isActive = Boolean(isActive);

    const customer = await prisma.customer.update({ where: { id }, data });
    res.json({ ok: true, data: customer });
  } catch (err) {
    next(err);
  }
});

// DELETE /api/customers/:id  — safe delete: block if linked orders/invoices exist
router.delete('/:id', requirePermission('delete:customers'), async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { id } = req.params;
    const existing = await prisma.customer.findUnique({ where: { id } });
    if (!existing) return next(createError('Customer not found.', 404, 'NOT_FOUND'));

    const [orderCount, invoiceCount] = await Promise.all([
      prisma.order.count({ where: { customerId: id } }),
      prisma.invoice.count({ where: { customerId: id } }),
    ]);

    if (orderCount > 0 || invoiceCount > 0) {
      return next(createError(
        `Cannot delete: customer has ${orderCount} order(s) and ${invoiceCount} invoice(s). Deactivate instead.`,
        409,
        'SAFE_DELETE_BLOCKED'
      ));
    }

    await prisma.customer.delete({ where: { id } });
    res.json({ ok: true, message: 'Customer deleted.' });
  } catch (err) {
    next(err);
  }
});

export default router;
