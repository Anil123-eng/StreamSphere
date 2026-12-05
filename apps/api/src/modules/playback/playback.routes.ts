import { Router } from 'express';
import { z } from 'zod';
import { randomUUID } from 'crypto';
import { prisma } from '@streamsphere/db';
import { asyncHandler, errors } from '../../lib/errors';
import { checkContentAccess } from '../entitlements/access';
import { signPlaybackToken, verifyPlaybackToken } from '../../lib/jwt';
import { cdn } from '../../integrations/cdn';
import { authenticate, AuthedRequest } from '../../middleware/auth';

export const playbackRouter = Router();

const MAX_CONCURRENT_DEVICES = 2;

const startSchema = z.object({
  contentId: z.string().uuid(),
  deviceId: z.string().uuid(),
  deviceName: z.string().max(120).optional(),
});

/**
 * POST /playback/sessions — authorize + start a playback session.
 *
 * Enforces, server-side, on every call:
 *   - a valid active subscription / entitlement (via checkContentAccess)
 *   - the concurrent-device limit (revokes the oldest session if exceeded)
 * Returns a short-lived signed playback token. The token alone is NOT sufficient
 * to keep playing: the media path re-checks the session against the DB.
 */
playbackRouter.post(
  '/sessions',
  authenticate,
  asyncHandler(async (req: AuthedRequest, res) => {
    const parsed = startSchema.safeParse(req.body);
    if (!parsed.success) throw errors.validation('Invalid playback request', parsed.error.flatten());
    const { contentId, deviceId, deviceName } = parsed.data;
    const userId = req.user!.id;

    // 1. Content must exist and be published.
    const content = await prisma.content.findFirst({ where: { id: contentId, status: 'PUBLISHED' } });
    if (!content) throw errors.notFound('Content not available');

    // 2. Entitlement check (the capstone: expired subscribers are rejected here).
    const access = await checkContentAccess(userId, contentId);
    if (!access.allowed) {
      throw errors.paymentRequired(
        access.reason === 'expired'
          ? 'Your subscription has expired. Renew to continue watching.'
          : 'An active subscription is required to watch this title.',
      );
    }

    // 3. Upsert device.
    const device = await prisma.device.upsert({
      where: { userId_deviceId: { userId, deviceId } },
      update: { lastSeenAt: new Date(), name: deviceName ?? 'Unknown device' },
      create: { userId, deviceId, name: deviceName ?? 'Unknown device' },
    });

    // 4. Enforce concurrent-device limit: expire oldest ACTIVE sessions if needed.
    const active = await prisma.playbackSession.findMany({
      where: { userId, status: 'ACTIVE', expiresAt: { gt: new Date() } },
      orderBy: { lastHeartbeatAt: 'asc' },
    });
    if (active.length >= MAX_CONCURRENT_DEVICES) {
      const toRevoke = active.slice(0, active.length - MAX_CONCURRENT_DEVICES + 1);
      await prisma.playbackSession.updateMany({
        where: { id: { in: toRevoke.map((s) => s.id) } },
        data: { status: 'REVOKED', revokedAt: new Date() },
      });
    }

    // 5. Create session with idempotent jti.
    const jti = randomUUID();
    const expiresAt = new Date(Date.now() + 1000 * 60 * 60 * 4); // 4h hard cap
    const session = await prisma.playbackSession.create({
      data: { userId, contentId, deviceId: device.id, jti, expiresAt },
    });

    const token = signPlaybackToken({ sub: session.id, uid: userId, cid: contentId });
    const source = await prisma.mediaAsset.findFirst({ where: { contentId, kind: 'SOURCE', status: 'READY' } });
    const playbackUrl = source ? cdn.signedUrl(source.storageKey, 120) : null;

    res.status(201).json({
      ok: true,
      data: { sessionId: session.id, playbackToken: token, expiresAt, playbackUrl, maxConcurrentDevices: MAX_CONCURRENT_DEVICES },
    });
  }),
);

/**
 * GET /playback/sessions/:id/authorize — the media path calls this (or the
 * signed-URL route below) to re-verify a session on every request. Replaying an
 * old token after the subscription expired or the session was revoked fails,
 * because we re-check DB state, not just the JWT signature/expiry.
 */
playbackRouter.get(
  '/sessions/:id/authorize',
  authenticate,
  asyncHandler(async (req: AuthedRequest, res) => {
    const session = await prisma.playbackSession.findUnique({ where: { id: req.params.id } });
    if (!session || session.userId !== req.user!.id) throw errors.notFound('Session not found');
    if (session.status !== 'ACTIVE' || session.expiresAt < new Date()) {
      throw errors.unauthorized('Playback session is no longer valid');
    }
    // Re-check entitlement: a subscription may have expired mid-session.
    const access = await checkContentAccess(session.userId, session.contentId);
    if (!access.allowed) {
      await prisma.playbackSession.update({ where: { id: session.id }, data: { status: 'REVOKED', revokedAt: new Date() } });
      throw errors.paymentRequired('Your subscription has expired');
    }
    res.json({ ok: true, data: { sessionId: session.id, valid: true, expiresAt: session.expiresAt } });
  }),
);

/**
 * GET /playback/media/:sessionId — returns a short-lived signed URL after full
 * server-side re-authorization. This is what protects the actual media bytes.
 */
playbackRouter.get(
  '/media/:sessionId',
  asyncHandler(async (req, res) => {
    const token = z.string().min(10).parse(req.header('x-playback-token'));
    let claims;
    try {
      claims = verifyPlaybackToken(token);
    } catch {
      throw errors.unauthorized('Invalid playback token');
    }
    if (claims.sub !== req.params.sessionId) throw errors.forbidden('Token/session mismatch');

    const session = await prisma.playbackSession.findUnique({ where: { id: claims.sub } });
    if (!session || session.status !== 'ACTIVE' || session.expiresAt < new Date()) {
      throw errors.unauthorized('Playback session expired or revoked');
    }
    // Capstone guard: re-verify entitlement at media-serving time.
    const access = await checkContentAccess(session.userId, session.contentId);
    if (!access.allowed) {
      await prisma.playbackSession.update({ where: { id: session.id }, data: { status: 'REVOKED', revokedAt: new Date() } });
      throw errors.paymentRequired('Subscription expired');
    }
    const source = await prisma.mediaAsset.findFirst({ where: { contentId: session.contentId, kind: 'SOURCE', status: 'READY' } });
    if (!source) throw errors.notFound('Media not available');
    res.json({ ok: true, data: { url: cdn.signedUrl(source.storageKey, 120), expiresIn: 120 } });
  }),
);

// Heartbeat: keep session alive + record last activity.
playbackRouter.post(
  '/sessions/:id/heartbeat',
  authenticate,
  asyncHandler(async (req: AuthedRequest, res) => {
    const session = await prisma.playbackSession.findUnique({ where: { id: req.params.id } });
    if (!session || session.userId !== req.user!.id) throw errors.notFound('Session not found');
    if (session.status !== 'ACTIVE' || session.expiresAt < new Date()) {
      throw errors.unauthorized('Session expired');
    }
    await prisma.playbackSession.update({ where: { id: session.id }, data: { lastHeartbeatAt: new Date() } });
    res.json({ ok: true, data: { valid: true } });
  }),
);