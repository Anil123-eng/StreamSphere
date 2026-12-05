import { NextFunction, Request, Response } from 'express';
import { Role } from '@streamsphere/db';
import { verifyAccessToken } from '../lib/jwt';
import { errors } from '../lib/errors';

export interface AuthedRequest extends Request {
  user?: { id: string; email: string; role: Role };
}

// Require a valid access token; attaches the caller identity to the request.
export function authenticate(req: AuthedRequest, _res: Response, next: NextFunction) {
  const header = req.header('authorization') ?? '';
  const [scheme, token] = header.split(' ');
  if (scheme?.toLowerCase() !== 'bearer' || !token) {
    return next(errors.unauthorized('Missing bearer token'));
  }
  try {
    const claims = verifyAccessToken(token);
    req.user = { id: claims.sub, email: claims.email, role: claims.role };
    next();
  } catch {
    next(errors.unauthorized('Invalid or expired token'));
  }
}

// RBAC: require the caller to hold one of the allowed roles.
export function authorize(...roles: Role[]) {
  return (req: AuthedRequest, _res: Response, next: NextFunction) => {
    if (!req.user) return next(errors.unauthorized());
    if (!roles.includes(req.user.role)) return next(errors.forbidden());
    next();
  };
}