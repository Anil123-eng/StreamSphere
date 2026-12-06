import { Router } from 'express';
import multer from 'multer';
import { z } from 'zod';
import { randomUUID } from 'crypto';
import { prisma } from '@streamsphere/db';
import { asyncHandler, errors } from '../../lib/errors';
import { authenticate, authorize, AuthedRequest } from '../../middleware/auth';
import { storage } from '../../integrations/storage';
import { enqueueProcessingJob } from '../../lib/bullmq';

export const assetsRouter = Router();

// Media Ops / Editor / Admin: upload a source asset and enqueue processing.
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 50 * 1024 * 1024 } });

assetsRouter.post(
  '/upload',
  authenticate,
  authorize('MEDIA_OPS', 'CONTENT_EDITOR', 'ADMIN'),
  upload.single('file'),
  asyncHandler(async (req: AuthedRequest, res) => {
    if (!req.file) throw errors.validation('No file uploaded (field name: file)');
    const contentId = z.string().uuid().parse(req.body.contentId);
    const content = await prisma.content.findUnique({ where: { id: contentId } });
    if (!content) throw errors.notFound('Content not found');

    const key = `media/${content.slug}/${randomUUID()}-source`;
    await storage.put(key, req.file.buffer, req.file.mimetype);

    const asset = await prisma.mediaAsset.create({
      data: {
        contentId,
        kind: 'SOURCE',
        storageKey: key,
        mimeType: req.file.mimetype,
        sizeBytes: BigInt(req.file.size),
        status: 'PENDING',
      },
    });

    // Enqueue job via BullMQ (idempotent). Non-fatal if Redis is down; the
    // ProcessingJob record is created as QUEUED and the worker picks it up once
    // Redis is available.
    const idempotencyKey = `transcode:${asset.id}`;
    try {
      await enqueueProcessingJob({ assetId: asset.id, idempotencyKey, type: 'TRANSCODE' });
    } catch {
      // worker will pick it up once Redis is back
    }
    await prisma.processingJob.create({
      data: { assetId: asset.id, type: 'TRANSCODE', idempotencyKey, status: 'QUEUED' },
    });

    res.status(201).json({ ok: true, data: { asset, storageKey: key, jobIdempotencyKey: idempotencyKey } });
  }),
);

// Processing status for an asset's jobs.
assetsRouter.get(
  '/:assetId/status',
  authenticate,
  authorize('MEDIA_OPS', 'CONTENT_EDITOR', 'ADMIN'),
  asyncHandler(async (req: AuthedRequest, res) => {
    const jobs = await prisma.processingJob.findMany({ where: { assetId: req.params.assetId }, orderBy: { submittedAt: 'desc' } });
    res.json({ ok: true, data: jobs });
  }),
);

// Public: serve media asset files (e.g. poster thumbnails) from local storage.
// Route uses (:path(*)) so storage keys with slashes (e.g. media/slug/thumb.jpg)
// are matched correctly. Must be defined after /upload and /:assetId/status.
// No authentication required so frontend can load poster images directly.
assetsRouter.get(
  '/:path(*)',
  asyncHandler(async (req, res) => {
    const { path: storageKey } = req.params;
    const asset = await prisma.mediaAsset.findFirst({
      where: { storageKey, status: 'READY' },
    });
    if (!asset) throw errors.notFound('Asset not found');
    const buffer = await storage.get(storageKey);
    res.setHeader('content-type', asset.mimeType);
    res.setHeader('cache-control', 'public, max-age=31536000, immutable');
    res.send(buffer);
  }),
);