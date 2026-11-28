import { Request, Response, NextFunction } from 'express';

export interface ApiError extends Error {
  statusCode?: number;
  code?: string;
}

export function createError(message: string, statusCode = 500, code?: string): ApiError {
  const err: ApiError = new Error(message);
  err.statusCode = statusCode;
  err.code = code;
  return err;
}

export function notFoundHandler(_req: Request, _res: Response, next: NextFunction): void {
  next(createError('Route not found', 404, 'NOT_FOUND'));
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function errorHandler(err: ApiError, _req: Request, res: Response, _next: NextFunction): void {
  const statusCode = err.statusCode ?? 500;
  const isDev = process.env.NODE_ENV === 'development';

  res.status(statusCode).json({
    ok: false,
    error: err.message || 'Internal Server Error',
    code: err.code,
    ...(isDev && { stack: err.stack }),
  });
}
