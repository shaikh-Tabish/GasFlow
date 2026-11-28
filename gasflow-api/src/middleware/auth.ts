import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import prisma from '../lib/prisma';
import { createError } from './errorHandler';
import { User } from '@prisma/client';

export interface AuthRequest extends Request {
  user?: User;
}

export async function authenticate(
  req: AuthRequest,
  _res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader?.startsWith('Bearer ')) {
      return next(createError('Authentication required. Provide a Bearer token.', 401, 'UNAUTHORIZED'));
    }

    const token = authHeader.slice(7);
    const secret = process.env.JWT_SECRET;
    if (!secret) {
      return next(createError('JWT secret not configured.', 500));
    }

    let payload: { userId: string };
    try {
      payload = jwt.verify(token, secret) as { userId: string };
    } catch {
      return next(createError('Invalid or expired token. Please sign in again.', 401, 'TOKEN_INVALID'));
    }

    const user = await prisma.user.findUnique({ where: { id: payload.userId } });
    if (!user) {
      return next(createError('User account not found.', 401, 'USER_NOT_FOUND'));
    }
    if (!user.isActive) {
      return next(createError('Your account has been deactivated.', 403, 'ACCOUNT_INACTIVE'));
    }

    req.user = user;
    next();
  } catch (err) {
    next(err);
  }
}
