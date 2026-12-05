import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '@streamsphere/db';
import { asyncHandler, errors } from '../../lib/errors';
import { authenticate, AuthedRequest } from '../../middleware/auth';

export const playlistsRouter = Router();

playlistsRouter.use(authenticate);

// List my playlists.
playlistsRouter.get(
  '/',
  asyncHandler(async (req: AuthedRequest, res) => {
    const items = await prisma.playlist.findMany({
      where: { userId: req.user!.id },
      orderBy: { updatedAt: 'desc' },
      include: { items: { include: { content: true }, orderBy: { position: 'asc' } } },
    });
    res.json({ ok: true, data: items });
  }),
);

playlistsRouter.post(
  '/',
  asyncHandler(async (req: AuthedRequest, res) => {
    const schema = z.object({ name: z.string().min(1).max(120), description: z.string().max(500).optional(), isPublic: z.boolean().default(false) });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) throw errors.validation('Invalid playlist payload');
    const pl = await prisma.playlist.create({ data: { userId: req.user!.id, ...parsed.data } });
    res.status(201).json({ ok: true, data: pl });
  }),
);

playlistsRouter.post(
  '/:id/items',
  asyncHandler(async (req: AuthedRequest, res) => {
    const schema = z.object({ contentId: z.string().uuid() });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) throw errors.validation('Invalid item');
    const pl = await prisma.playlist.findFirst({ where: { id: req.params.id, userId: req.user!.id } });
    if (!pl) throw errors.notFound('Playlist not found');
    const content = await prisma.content.findUnique({ where: { id: parsed.data.contentId } });
    if (!content) throw errors.notFound('Content not found');

    const count = await prisma.playlistItem.count({ where: { playlistId: pl.id } });
    const item = await prisma.playlistItem.create({
      data: { playlistId: pl.id, contentId: content.id, position: count },
    });
    await prisma.playlist.update({ where: { id: pl.id }, data: { updatedAt: new Date() } });
    res.status(201).json({ ok: true, data: item });
  }),
);

playlistsRouter.delete(
  '/:id/items/:contentId',
  asyncHandler(async (req: AuthedRequest, res) => {
    const pl = await prisma.playlist.findFirst({ where: { id: req.params.id, userId: req.user!.id } });
    if (!pl) throw errors.notFound('Playlist not found');
    await prisma.playlistItem.deleteMany({ where: { playlistId: pl.id, contentId: req.params.contentId } });
    res.json({ ok: true, data: { removed: true } });
  }),
);

playlistsRouter.delete(
  '/:id',
  asyncHandler(async (req: AuthedRequest, res) => {
    const pl = await prisma.playlist.findFirst({ where: { id: req.params.id, userId: req.user!.id } });
    if (!pl) throw errors.notFound('Playlist not found');
    await prisma.playlist.delete({ where: { id: pl.id } });
    res.json({ ok: true, data: { deleted: true } });
  }),
);