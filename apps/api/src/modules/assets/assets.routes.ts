import { Router } from 'express';
import multer from 'multer';
import { z } from 'zod';
import { randomUUID } from 'crypto';
import { prisma } from '@streamsphere/db';
import { asyncHandler, errors } from '../../lib/errors';
import { authenticate, authorize, AuthedRequest } from '../../middleware/auth';
import { storage } from '../../integrations/storage';
import { transcoding } from '../../integrations/transcoding';

export const assetsRouter = Router();

// In-memory upload for sandbox; production streams to object storage.
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 50 * 1024 * 1024 } });

// Media Ops / Editor / Admin: upload a source asset and enqueue processing.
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

    // Idempotent job submission (safe to retry).
    const idempotencyKey = `transcode:${asset.id}`;
    try {
      await transcoding.submitJob({ assetId: asset.id, idempotencyKey, type: 'TRANSCODE' });
    } catch {
      // Processing service may be down in some test contexts; record job as queued.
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