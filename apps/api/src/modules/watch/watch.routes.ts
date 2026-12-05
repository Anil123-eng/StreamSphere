import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '@streamsphere/db';
import { asyncHandler, errors } from '../../lib/errors';
import { authenticate, AuthedRequest } from '../../middleware/auth';

export const watchRouter = Router();
watchRouter.use(authenticate);

// Upsert watch progress (idempotent upsert on user+content+device).
watchRouter.put(
  '/progress',
  asyncHandler(async (req: AuthedRequest, res) => {
    const schema = z.object({
      contentId: z.string().uuid(),
      deviceId: z.string().uuid().optional(),
      positionSeconds: z.number().int().min(0),
      durationSeconds: z.number().int().min(0),
      completed: z.boolean().default(false),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) throw errors.validation('Invalid progress payload');
    const { contentId, deviceId, positionSeconds, durationSeconds, completed } = parsed.data;

    const content = await prisma.content.findUnique({ where: { id: contentId } });
    if (!content) throw errors.notFound('Content not found');

    const progress = await prisma.watchProgress.upsert({
      where: { userId_contentId_deviceId: { userId: req.user!.id, contentId, deviceId: deviceId ?? null as any } },
      update: { positionSeconds, durationSeconds, completed },
      create: { userId: req.user!.id, contentId, deviceId: deviceId ?? null, positionSeconds, durationSeconds, completed },
    });

    await prisma.watchHistory.create({
      data: {
        userId: req.user!.id,
        contentId,
        deviceId: deviceId ?? null,
        eventType: completed ? 'COMPLETE' : 'PROGRESS',
        positionSeconds,
      },
    });
    res.json({ ok: true, data: progress });
  }),
);

watchRouter.get(
  '/progress',
  asyncHandler(async (req: AuthedRequest, res) => {
    const items = await prisma.watchProgress.findMany({
      where: { userId: req.user!.id },
      orderBy: { updatedAt: 'desc' },
      include: { content: true },
      take: 50,
    });
    res.json({ ok: true, data: items });
  }),
);

watchRouter.get(
  '/history',
  asyncHandler(async (req: AuthedRequest, res) => {
    const items = await prisma.watchHistory.findMany({
      where: { userId: req.user!.id },
      orderBy: { createdAt: 'desc' },
      include: { content: true },
      take: 100,
    });
    res.json({ ok: true, data: items });
  }),
);