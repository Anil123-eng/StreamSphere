import request from 'supertest';
import { app } from './helpers';

describe('Auth (Assessment 02)', () => {
  it('registers a new viewer (success path)', async () => {
    const email = `reg-${Date.now()}@test.local`;
    const res = await request(app).post('/api/auth/register').send({ email, password: 'Password123!', name: 'New Viewer' });
    expect(res.status).toBe(201);
    expect(res.body.data.accessToken).toBeDefined();
    expect(res.body.data.tokenType).toBe('Bearer');
  });

  it('rejects invalid registration payload (invalid input)', async () => {
    const res = await request(app).post('/api/auth/register').send({ email: 'not-an-email', password: '123' });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('rejects duplicate email (conflict / boundary)', async () => {
    const email = `dup-${Date.now()}@test.local`;
    await request(app).post('/api/auth/register').send({ email, password: 'Password123!', name: 'Dup' });
    const res = await request(app).post('/api/auth/register').send({ email, password: 'Password123!', name: 'Dup' });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('CONFLICT');
  });

  it('rejects wrong password (failure path)', async () => {
    const res = await request(app).post('/api/auth/login').send({ email: 'viewer@streamsphere.test', password: 'wrong' });
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHORIZED');
  });

  it('returns the current user with a valid token (authorization)', async () => {
    const login = await request(app).post('/api/auth/login').send({ email: 'viewer@streamsphere.test', password: 'Password123!' });
    const token = login.body.data.accessToken;
    const res = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.data.email).toBe('viewer@streamsphere.test');
  });

  it('rejects /me without a token (authorization boundary)', async () => {
    const res = await request(app).get('/api/auth/me');
    expect(res.status).toBe(401);
  });

  it('refresh token is revoked after logout (session revocation)', async () => {
    const login = await request(app).post('/api/auth/login').send({ email: 'viewer@streamsphere.test', password: 'Password123!' });
    const { accessToken, refreshToken } = login.body.data;
    const logout = await request(app).post('/api/auth/logout').set('Authorization', `Bearer ${accessToken}`);
    expect(logout.status).toBe(200);
    const refresh = await request(app).post('/api/auth/refresh').send({ refreshToken });
    expect(refresh.status).toBe(401);
    // restore token version by logging in again (keeps other tests deterministic)
    await request(app).post('/api/auth/login').send({ email: 'viewer@streamsphere.test', password: 'Password123!' });
  });
});