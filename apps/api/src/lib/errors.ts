import { NextFunction, Request, Response } from 'express';

export type ErrorCode =
  | 'VALIDATION_ERROR'
  | 'UNAUTHORIZED'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'CONFLICT'
  | 'PAYMENT_REQUIRED'
  | 'RATE_LIMITED'
  | 'UPSTREAM_ERROR'
  | 'INTERNAL';

// Application error carrying an HTTP status, stable machine code, and optional
// structured details. Never leaks stack traces to clients.
export class AppError extends Error {
  constructor(
    public status: number,
    public code: ErrorCode,
    message: string,
    public details?: unknown,
  ) {
    super(message);
    this.name = 'AppError';
  }
}

export const errors = {
  validation: (msg: string, details?: unknown) => new AppError(400, 'VALIDATION_ERROR', msg, details),
  unauthorized: (msg = 'Authentication required') => new AppError(401, 'UNAUTHORIZED', msg),
  forbidden: (msg = 'You do not have permission to perform this action') => new AppError(403, 'FORBIDDEN', msg),
  notFound: (msg = 'Resource not found') => new AppError(404, 'NOT_FOUND', msg),
  conflict: (msg: string) => new AppError(409, 'CONFLICT', msg),
  paymentRequired: (msg = 'An active subscription is required') => new AppError(402, 'PAYMENT_REQUIRED', msg),
  upstream: (msg = 'An upstream service failed') => new AppError(502, 'UPSTREAM_ERROR', msg),
};

// Final Express error handler. Produces the consistent error envelope and hides
// internal details/stack traces from clients.
export function errorHandler(err: unknown, req: Request, res: Response, _next: NextFunction) {
  if (err instanceof AppError) {
    res.status(err.status).json({
      ok: false,
      error: { code: err.code, message: err.message, details: err.details },
      requestId: (req as any).requestId,
    });
    return;
  }
  // eslint-disable-next-line no-console
  console.error('Unhandled error', err);
  res.status(500).json({
    ok: false,
    error: { code: 'INTERNAL', message: 'An unexpected error occurred' },
    requestId: (req as any).requestId,
  });
}

// Wrap async route handlers so thrown errors reach the error handler.
export const asyncHandler =
  (fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown>) =>
  (req: Request, res: Response, next: NextFunction) =>
    Promise.resolve(fn(req, res, next)).catch(next);