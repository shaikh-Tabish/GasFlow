import { Response, NextFunction } from 'express';
import { AuthRequest } from './auth';
import { PermissionAction, hasPermission } from '../lib/rbac';
import { createError } from './errorHandler';

export function requirePermission(action: PermissionAction) {
  return (req: AuthRequest, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      return next(createError('Authentication required.', 401, 'UNAUTHORIZED'));
    }
    if (!hasPermission(req.user.role, action)) {
      return next(
        createError(
          `403 Forbidden: Your role (${req.user.role}) does not have permission to perform: ${action}`,
          403,
          'FORBIDDEN'
        )
      );
    }
    next();
  };
}
