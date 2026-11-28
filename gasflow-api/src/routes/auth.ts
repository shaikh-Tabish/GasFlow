import { Router, Request, Response, NextFunction } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import prisma from '../lib/prisma';
import { createError } from '../middleware/errorHandler';
import { authenticate, AuthRequest } from '../middleware/auth';

const router = Router();

// POST /api/auth/login
router.post('/login', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return next(createError('Email and password are required.', 400, 'VALIDATION_ERROR'));
    }

    const user = await prisma.user.findUnique({ where: { email: String(email).toLowerCase() } });

    if (!user || !user.isActive) {
      return next(createError('Invalid email or password.', 401, 'AUTH_FAILED'));
    }

    const passwordMatch = await bcrypt.compare(String(password), user.password);
    if (!passwordMatch) {
      return next(createError('Invalid email or password.', 401, 'AUTH_FAILED'));
    }

    const secret = process.env.JWT_SECRET;
    if (!secret) return next(createError('JWT secret not configured.', 500));

    const expiresIn = process.env.JWT_EXPIRES_IN || '7d';
    const token = jwt.sign({ userId: user.id }, secret, { expiresIn } as jwt.SignOptions);

    res.json({
      ok: true,
      token,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        phone: user.phone,
      },
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/auth/me
router.get('/me', authenticate, async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const user = req.user!;
    res.json({
      ok: true,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        phone: user.phone,
        isActive: user.isActive,
        createdAt: user.createdAt,
      },
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/auth/logout  (stateless JWT — just a convenience endpoint)
router.post('/logout', authenticate, (_req: AuthRequest, res: Response) => {
  res.json({ ok: true, message: 'Logged out successfully. Clear your token on the client.' });
});

export default router;
