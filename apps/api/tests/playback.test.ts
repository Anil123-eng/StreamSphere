import request from 'supertest';
import { randomUUID } from 'crypto';
import { app, prisma, registerAndLogin } from './helpers';

async function contentIdBySlug(slug: string): Promise<string> {
  const c = await prisma.content.findUniqueOrThrow({ where: { slug } });
  return c.id;
}

describe('Playback session engine + capstone (Assessments 04, 07, 12)', () => {
  it('starts a session for an active subscriber (success path)', async () => {
    const token = await (async () => {
      const r = await request(app).post('/api/auth/login').send({ email: 'viewer@streamsphere.test', password: 'Password123!' });
      return r.body.data.accessToken;
    })();
    const contentId = await contentIdBySlug('neon-horizon');
    const res = await request(app)
      .post('/api/playback/sessions')
      .set('Authorization', `Bearer ${token}`)
      .send({ contentId, deviceId: randomUUID(), deviceName: 'Living Room TV' });
    expect(res.status).toBe(201);
    expect(res.body.data.playbackToken).toBeDefined();
    expect(res.body.data.sessionId).toBeDefined();

    // cleanup session
    await prisma.playbackSession.deleteMany({ where: { userId: (await prisma.user.findUniqueOrThrow({ where: { email: 'viewer@streamsphere.test' } })).id } });
  });

  it('rejects an expired subscriber (capstone: expired subscription)', async () => {
    const { token, email } = await registerAndLogin('expired');
    const user = await prisma.user.findUniqueOrThrow({ where: { email } });
    // create an EXPIRED subscription for this user
    await prisma.subscription.create({
      data: { userId: user.id, plan: 'PREMIUM', status: 'EXPIRED', startedAt: new Date(Date.now() - 1000 * 86400 * 60), expiresAt: new Date(Date.now() - 1000 * 86400) },
    });
    const contentId = await contentIdBySlug('neon-horizon');
    const res = await request(app)
      .post('/api/playback/sessions')
      .set('Authorization', `Bearer ${token}`)
      .send({ contentId, deviceId: randomUUID() });
    expect(res.status).toBe(402);
    expect(res.body.error.code).toBe('PAYMENT_REQUIRED');
    expect(res.body.error.message).toMatch(/expired/i);
  });

  it('rejects replaying an old playback token after the session is revoked (capstone)', async () => {
    const login = await request(app).post('/api/auth/login').send({ email: 'viewer@streamsphere.test', password: 'Password123!' });
    const token = login.body.data.accessToken;
    const contentId = await contentIdBySlug('the-quiet-harbor');
    const start = await request(app)
      .post('/api/playback/sessions')
      .set('Authorization', `Bearer ${token}`)
      .send({ contentId, deviceId: randomUUID() });
    expect(start.status).toBe(201);
    const { sessionId, playbackToken } = start.body.data;

    // Token works while session is ACTIVE.
    const okMedia = await request(app).get(`/api/playback/media/${sessionId}`).set('x-playback-token', playbackToken);
    expect(okMedia.status).toBe(200);

    // Revoke the session (simulates expiry / admin action / device-limit eviction).
    await prisma.playbackSession.update({ where: { id: sessionId }, data: { status: 'REVOKED', revokedAt: new Date() } });

    // Replaying the SAME token now fails — server re-checks DB state, not just JWT.
    const replay = await request(app).get(`/api/playback/media/${sessionId}`).set('x-playback-token', playbackToken);
    expect(replay.status).toBe(401);

    await prisma.playbackSession.deleteMany({ where: { id: sessionId } });
  });

  it('rejects media request with a token for a different session (token/session binding)', async () => {
    const login = await request(app).post('/api/auth/login').send({ email: 'viewer@streamsphere.test', password: 'Password123!' });
    const token = login.body.data.accessToken;
    const contentId = await contentIdBySlug('neon-horizon');
    const start = await request(app).post('/api/playback/sessions').set('Authorization', `Bearer ${token}`).send({ contentId, deviceId: randomUUID() });
    const { sessionId, playbackToken } = start.body.data;
    const other = randomUUID();
    const res = await request(app).get(`/api/playback/media/${other}`).set('x-playback-token', playbackToken);
    expect(res.status).toBe(403);
    await prisma.playbackSession.deleteMany({ where: { id: sessionId } });
  });

  it('enforces the concurrent-device limit (boundary)', async () => {
    const login = await request(app).post('/api/auth/login').send({ email: 'viewer@streamsphere.test', password: 'Password123!' });
    const token = login.body.data.accessToken;
    const userId = (await prisma.user.findUniqueOrThrow({ where: { email: 'viewer@streamsphere.test' } })).id;
    await prisma.playbackSession.deleteMany({ where: { userId } });
    const contentId = await contentIdBySlug('neon-horizon');

    const ids: string[] = [];
    for (let i = 0; i < 3; i++) {
      const r = await request(app).post('/api/playback/sessions').set('Authorization', `Bearer ${token}`).send({ contentId, deviceId: randomUUID() });
      expect(r.status).toBe(201);
      ids.push(r.body.data.sessionId);
    }
    const activeCount = await prisma.playbackSession.count({ where: { userId, status: 'ACTIVE' } });
    expect(activeCount).toBeLessThanOrEqual(2);
    await prisma.playbackSession.deleteMany({ where: { userId } });
  });

  it('rejects invalid playback payload (invalid input)', async () => {
    const login = await request(app).post('/api/auth/login').send({ email: 'viewer@streamsphere.test', password: 'Password123!' });
    const res = await request(app).post('/api/playback/sessions').set('Authorization', `Bearer ${login.body.data.accessToken}`).send({ contentId: 'nope' });
    expect(res.status).toBe(400);
  });
});