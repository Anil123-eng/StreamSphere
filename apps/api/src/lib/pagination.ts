import { NextFunction, Request, Response } from 'express';

const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 100;

export interface Pagination {
  page: number;
  limit: number;
  skip: number;
}

// Parse + clamp `?page`/`?limit` and expose a normalized pagination object.
export function parsePagination(req: Request): Pagination {
  const page = Math.max(1, parseInt(String(req.query.page ?? '1'), 10) || 1);
  const limit = Math.min(MAX_LIMIT, Math.max(1, parseInt(String(req.query.limit ?? DEFAULT_LIMIT), 10) || DEFAULT_LIMIT));
  return { page, limit, skip: (page - 1) * limit };
}

export function paginated<T>(items: T[], total: number, p: Pagination) {
  const totalPages = Math.ceil(total / p.limit) || 1;
  return {
    items,
    page: p.page,
    limit: p.limit,
    total,
    totalPages,
    hasNext: p.page < totalPages,
  };
}