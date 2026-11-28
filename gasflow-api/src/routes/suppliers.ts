import { Router, Response, NextFunction } from 'express';
import prisma from '../lib/prisma';
import { authenticate, AuthRequest } from '../middleware/auth';
import { requirePermission } from '../middleware/rbac';
import { createError } from '../middleware/errorHandler';

const router = Router();
router.use(authenticate, requirePermission('view:purchases'));

// GET /api/suppliers
router.get('/', async (_req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const suppliers = await prisma.supplier.findMany({
      where: { isActive: true },
      orderBy: { name: 'asc' },
      include: { _count: { select: { purchases: true } } },
    });
    res.json({ ok: true, data: suppliers });
  } catch (err) {
    next(err);
  }
});

// GET /api/suppliers/:id
router.get('/:id', async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const supplier = await prisma.supplier.findUnique({
      where: { id: req.params.id },
      include: { purchases: { orderBy: { createdAt: 'desc' }, take: 20 } },
    });
    if (!supplier) return next(createError('Supplier not found.', 404, 'NOT_FOUND'));
    res.json({ ok: true, data: supplier });
  } catch (err) {
    next(err);
  }
});

// POST /api/suppliers
router.post('/', requirePermission('create:purchases'), async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { name, contactPerson, phone, address } = req.body;
    if (!name) return next(createError('name is required.', 400, 'VALIDATION_ERROR'));

    const supplier = await prisma.supplier.create({
      data: {
        name: String(name).trim(),
        contactPerson: contactPerson ? String(contactPerson).trim() : '',
        phone: phone ? String(phone).trim() : '',
        address: address ? String(address).trim() : '',
      },
    });
    res.status(201).json({ ok: true, data: supplier });
  } catch (err) {
    next(err);
  }
});

// PUT /api/suppliers/:id
router.put('/:id', requirePermission('create:purchases'), async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { id } = req.params;
    const existing = await prisma.supplier.findUnique({ where: { id } });
    if (!existing) return next(createError('Supplier not found.', 404, 'NOT_FOUND'));

    const { name, contactPerson, phone, address, isActive } = req.body;
    const data: Record<string, unknown> = {};
    if (name !== undefined) data.name = String(name).trim();
    if (contactPerson !== undefined) data.contactPerson = String(contactPerson).trim();
    if (phone !== undefined) data.phone = String(phone).trim();
    if (address !== undefined) data.address = String(address).trim();
    if (isActive !== undefined) data.isActive = Boolean(isActive);

    const supplier = await prisma.supplier.update({ where: { id }, data });
    res.json({ ok: true, data: supplier });
  } catch (err) {
    next(err);
  }
});

export default router;
