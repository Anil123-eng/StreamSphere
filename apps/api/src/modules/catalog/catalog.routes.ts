import { Router } from 'express';
import { z } from 'zod';
import { prisma, ContentStatus } from '@streamsphere/db';
import { asyncHandler, errors } from '../../lib/errors';
import { parsePagination, paginated } from '../../lib/pagination';
import { authenticate, authorize, AuthedRequest } from '../../middleware/auth';
import { searchMoviePoster } from '../../integrations/tmdb';

export const catalogRouter = Router();

const contentCreate = z.object({
  title: z.string().min(1).max(200),
  slug: z.string().min(1).max(200).regex(/^[a-z0-9-]+$/),
  description: z.string().max(4000).optional(),
  type: z.enum(['MOVIE', 'SERIES', 'EPISODE']).default('MOVIE'),
  genre: z.string().max(80).optional(),
  language: z.string().max(80).optional(),
  releaseYear: z.number().int().min(1900).max(2100).optional(),
  maturityRating: z.string().max(20).optional(),
  durationSeconds: z.number().int().min(0).optional(),
  categorySlugs: z.array(z.string()).optional(),
});

// Public: list published content with filtering + pagination.
catalogRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    const p = parsePagination(req);
    const where: any = { status: ContentStatus.PUBLISHED };
    if (typeof req.query.type === 'string') where.type = req.query.type;
    if (typeof req.query.genre === 'string') where.genre = req.query.genre;
    if (typeof req.query.language === 'string') where.language = req.query.language;
    if (typeof req.query.q === 'string' && req.query.q.trim()) {
      where.OR = [
        { title: { contains: req.query.q.trim(), mode: 'insensitive' } },
        { description: { contains: req.query.q.trim(), mode: 'insensitive' } },
      ];
    }
    const [items, total] = await Promise.all([
      prisma.content.findMany({
        where,
        skip: p.skip,
        take: p.limit,
        orderBy: { publishedAt: 'desc' },
        include: { categories: { include: { category: true } } },
      }),
      prisma.content.count({ where }),
    ]);

    // Resolve posterUrl from TMDB when null (no DB modification).
    const resolvedItems = await Promise.all(
      items.map(async (item) => {
        if (item.posterUrl) return item;
        const resolved = await searchMoviePoster(item.title, item.releaseYear ?? undefined);
        return resolved ? { ...item, posterUrl: resolved } : item;
      }),
    );

    res.json({ ok: true, data: paginated(resolvedItems, total, p) });
  }),
);

// Public: single published item.
catalogRouter.get(
  '/:idOrSlug',
  asyncHandler(async (req, res) => {
    const key = req.params.idOrSlug;
    const isUuid = /^[0-9a-f-]{36}$/i.test(key);
    const content = await prisma.content.findFirst({
      where: { ...(isUuid ? { id: key } : { slug: key }), status: ContentStatus.PUBLISHED },
      include: {
        categories: { include: { category: true } },
        assets: { where: { status: 'READY' } },
      },
    });
    if (!content) throw errors.notFound('Content not found');

    // Resolve posterUrl from TMDB when null (no DB modification).
    let resolvedContent = content;
    if (!content.posterUrl) {
      const resolved = await searchMoviePoster(
        content.title,
        content.releaseYear ?? undefined,
      );
      if (resolved) {
        resolvedContent = { ...content, posterUrl: resolved };
      }
    }

    res.json({ ok: true, data: resolvedContent });
  }),
);

// Editor/Admin: create content.
catalogRouter.post(
  '/',
  authenticate,
  authorize('CONTENT_EDITOR', 'ADMIN'),
  asyncHandler(async (req: AuthedRequest, res) => {
    const parsed = contentCreate.safeParse(req.body);
    if (!parsed.success) throw errors.validation('Invalid content payload', parsed.error.flatten());
    const { categorySlugs, ...data } = parsed.data;

    const content = await prisma.content.create({
      data: {
        ...data,
        status: ContentStatus.DRAFT,
        categories: categorySlugs
          ? { create: [] } // populated below
          : undefined,
      },
    });

    if (categorySlugs?.length) {
      const cats = await prisma.category.findMany({ where: { slug: { in: categorySlugs } } });
      for (const c of cats) {
        await prisma.contentCategory.create({ data: { contentId: content.id, categoryId: c.id } });
      }
    }
    res.status(201).json({ ok: true, data: content });
  }),
);

// Editor/Admin: publish (explicit state transition).
catalogRouter.post(
  '/:id/publish',
  authenticate,
  authorize('CONTENT_EDITOR', 'ADMIN'),
  asyncHandler(async (req: AuthedRequest, res) => {
    const content = await prisma.content.findUnique({ where: { id: req.params.id } });
    if (!content) throw errors.notFound('Content not found');
    if (content.status !== ContentStatus.DRAFT) throw errors.conflict('Only draft content can be published');
    const updated = await prisma.content.update({
      where: { id: content.id },
      data: { status: ContentStatus.PUBLISHED, publishedAt: new Date() },
    });
    await prisma.auditLog.create({
      data: { actorId: req.user!.id, action: 'content.publish', entityType: 'Content', entityId: content.id },
    });
    res.json({ ok: true, data: updated });
  }),
);

// Public: categories.
catalogRouter.get(
  '/categories/all',
  asyncHandler(async (_req, res) => {
    const categories = await prisma.category.findMany({ orderBy: { name: 'asc' } });
    res.json({ ok: true, data: categories });
  }),
);