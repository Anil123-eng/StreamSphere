import request from 'supertest';
import { app, login, registerAndLogin } from './helpers';

describe('Catalog (Assessment 02)', () => {
  it('lists published content (success path)', async () => {
    const res = await request(app).get('/api/catalog?limit=5');
    expect(res.status).toBe(200);
    expect(res.body.data.items.length).toBeGreaterThan(0);
    expect(res.body.data.items[0].status).toBe('PUBLISHED');
    expect(res.body.data).toHaveProperty('totalPages');
  });

  it('filters by query (success path)', async () => {
    const res = await request(app).get('/api/catalog?q=Matrix');
    expect(res.status).toBe(200);
    expect(res.body.data.items.length).toBeGreaterThan(0);
    expect(res.body.data.items.every((c: any) => /matrix/i.test(c.title) || /matrix/i.test(c.description ?? ''))).toBe(true);
  });

  it('returns a single item by slug (success path)', async () => {
    const res = await request(app).get('/api/catalog/the-matrix');
    expect(res.status).toBe(200);
    expect(res.body.data.slug).toBe('the-matrix');
  });

  it('404s for unknown content (failure path)', async () => {
    const res = await request(app).get('/api/catalog/does-not-exist');
    expect(res.status).toBe(404);
  });

  it('forbids a viewer from creating content (authorization)', async () => {
    const { token } = await registerAndLogin('catalog-viewer');
    const res = await request(app)
      .post('/api/catalog')
      .set('Authorization', `Bearer ${token}`)
      .send({ title: 'Hacked', slug: `hacked-${Date.now()}` });
    expect(res.status).toBe(403);
  });

  it('lets an editor create and publish content (state transition)', async () => {
    const token = await login('editor@streamsphere.test', 'Password123!');
    const slug = `test-${Date.now()}`;
    const create = await request(app)
      .post('/api/catalog')
      .set('Authorization', `Bearer ${token}`)
      .send({ title: 'Editor Created', slug, type: 'MOVIE' });
    expect(create.status).toBe(201);
    const id = create.body.data.id;

    const publish = await request(app).post(`/api/catalog/${id}/publish`).set('Authorization', `Bearer ${token}`);
    expect(publish.status).toBe(200);
    expect(publish.body.data.status).toBe('PUBLISHED');

    // cleanup
    const { prisma } = await import('./helpers');
    await prisma.content.delete({ where: { id } });
  });

  it('rejects invalid content payload (invalid input)', async () => {
    const token = await login('editor@streamsphere.test', 'Password123!');
    const res = await request(app)
      .post('/api/catalog')
      .set('Authorization', `Bearer ${token}`)
      .send({ title: '', slug: 'Bad Slug!' });
    expect(res.status).toBe(400);
  });
});