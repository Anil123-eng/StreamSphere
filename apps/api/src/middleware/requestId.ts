import { NextFunction, Request, Response } from 'express';
import { randomUUID } from 'crypto';

// Attach a correlation/request id to every request and echo it back via header so
// clients and logs can be correlated (Observability NFR).
export function requestId(req: Request, res: Response, next: NextFunction) {
  const incoming = req.header('x-request-id');
  const id = incoming && incoming.length <= 128 ? incoming : randomUUID();
  (req as any).requestId = id;
  res.setHeader('x-request-id', id);
  next();
}