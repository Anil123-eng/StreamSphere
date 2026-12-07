import request from 'supertest';
import { createApp } from '../src/app';
import { prisma } from '@streamsphere/db';

export const app = createApp();

export async function login(email: string, password: string) {
  const res = await request(app).post('/api/auth/login').send({ email, password });
  if (res.status !== 200) throw new Error(`login failed: ${res.status} ${JSON.stringify(res.body)}`);
  return res.body.data.accessToken as string;
}

export async function registerAndLogin(prefix: string) {
  const email = `${prefix}-${Date.now()}@test.local`;
  const password = `TestPass-${Date.now()}!`;
  const reg = await request(app).post('/api/auth/register').send({ email, password, name: 'Test User' });
  if (reg.status !== 201) throw new Error(`register failed: ${reg.status}`);
  return { email, token: reg.body.data.accessToken as string, refreshToken: reg.body.data.refreshToken as string, password };
}

// Activate a subscription directly in the DB so playback/entitlement tests have
// a valid entitlement without going through the sandbox checkout flow.
export async function grantActiveSubscription(
  email: string,
  opts: { plan?: 'PREMIUM' | 'ANNUAL'; status?: 'ACTIVE' | 'EXPIRED'; expiresAt?: Date } = {},
) {
  const user = await prisma.user.findUniqueOrThrow({ where: { email } });
  return prisma.subscription.create({
    data: {
      userId: user.id,
      plan: opts.plan ?? 'PREMIUM',
      status: opts.status ?? 'ACTIVE',
      startedAt: new Date(),
      expiresAt: opts.expiresAt ?? new Date(Date.now() + 1000 * 60 * 60 * 24 * 30),
      autoRenew: true,
    },
  });
}

export { prisma };