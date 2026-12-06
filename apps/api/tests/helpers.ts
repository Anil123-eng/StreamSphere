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

export { prisma };