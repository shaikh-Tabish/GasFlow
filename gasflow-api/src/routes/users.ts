import { Router, Response, NextFunction } from 'express';
import bcrypt from 'bcryptjs';
import prisma from '../lib/prisma';
import { authenticate, AuthRequest } from '../middleware/auth';
import { requirePermission } from '../middleware/rbac';
import { createError } from '../middleware/errorHandler';
import { UserRole } from '@prisma/client';

const router = Router();
router.use(authenticate);

const omitPassword = (u: { password: string; [key: string]: unknown }) => {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { password, ...rest } = u;
  return rest;
};

// GET /api/users
router.get('/', requirePermission('manage:users'), async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const users = await prisma.user.findMany({
      orderBy: { name: 'asc' },
    });
    res.json({ ok: true, data: users.map(omitPassword) });
  } catch (err) {
    next(err);
  }
});

// POST /api/users
router.post('/', requirePermission('manage:users'), async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { name, email, password, role, phone } = req.body;

    if (!name || !email || !password || !role) {
      return next(createError('name, email, password, role are required.', 400, 'VALIDATION_ERROR'));
    }

    const validRoles: UserRole[] = ['ADMIN', 'STAFF', 'DELIVERY'];
    if (!validRoles.includes(role)) {
      return next(createError(`role must be one of: ${validRoles.join(', ')}`, 400, 'VALIDATION_ERROR'));
    }

    const existing = await prisma.user.findUnique({ where: { email: String(email).toLowerCase() } });
    if (existing) {
      return next(createError('A user with this email already exists.', 409, 'DUPLICATE'));
    }

    const hash = await bcrypt.hash(String(password), 12);
    const user = await prisma.user.create({
      data: {
        name: String(name).trim(),
        email: String(email).toLowerCase().trim(),
        password: hash,
        role: role as UserRole,
        phone: phone ? String(phone).trim() : '',
      },
    });

    res.status(201).json({ ok: true, data: omitPassword(user as unknown as { password: string; [key: string]: unknown }) });
  } catch (err) {
    next(err);
  }
});

// PUT /api/users/:id
router.put('/:id', requirePermission('manage:users'), async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { id } = req.params;
    const { name, email, role, phone, isActive, password } = req.body;

    const existing = await prisma.user.findUnique({ where: { id } });
    if (!existing) return next(createError('User not found.', 404, 'NOT_FOUND'));

    const data: Record<string, unknown> = {};
    if (name !== undefined) data.name = String(name).trim();
    if (email !== undefined) data.email = String(email).toLowerCase().trim();
    if (role !== undefined) data.role = role as UserRole;
    if (phone !== undefined) data.phone = String(phone).trim();
    if (isActive !== undefined) data.isActive = Boolean(isActive);
    if (password) data.password = await bcrypt.hash(String(password), 12);

    const user = await prisma.user.update({ where: { id }, data });
    res.json({ ok: true, data: omitPassword(user as unknown as { password: string; [key: string]: unknown }) });
  } catch (err) {
    next(err);
  }
});

// DELETE /api/users/:id
router.delete('/:id', requirePermission('manage:users'), async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const { id } = req.params;
    if (req.user!.id === id) {
      return next(createError('You cannot delete your own account.', 400, 'SELF_DELETE'));
    }
    const existing = await prisma.user.findUnique({ where: { id } });
    if (!existing) return next(createError('User not found.', 404, 'NOT_FOUND'));

    await prisma.user.update({ where: { id }, data: { isActive: false } });
    res.json({ ok: true, message: 'User deactivated.' });
  } catch (err) {
    next(err);
  }
});

export default router;
