import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { createInMemoryPrisma } from './helpers/inMemoryPrisma.js';

function setup() {
  const prisma = createInMemoryPrisma();
  const app = createApp({
    prisma,
    clock: () => new Date('2026-12-01T04:00:00.000Z')
  });
  return { app };
}

describe('Public landing vs authenticated application protection', () => {
  it('keeps the featured Kural public and blocks every private content API before login', async () => {
    const { app } = setup();

    const featured = await request(app).get('/api/kurals/featured');
    expect(featured.status).toBe(200);
    expect(featured.body.kural.number).toBeGreaterThanOrEqual(1);
    expect(featured.body.kural.number).toBeLessThanOrEqual(1330);

    const protectedGets = [
      '/api/kurals/validation',
      '/api/kurals',
      '/api/kurals/1',
      '/api/kurals/today',
      '/api/sections',
      '/api/chapters',
      '/api/chapters/1/kurals',
      '/api/journey',
      '/api/readings/history',
      '/api/notifications',
      '/api/circles'
    ];

    for (const path of protectedGets) {
      const response = await request(app).get(path);
      expect(response.status, path).toBe(401);
    }
  });

  it('allows authenticated readers to open the library and validation endpoints', async () => {
    const { app } = setup();
    const agent = request.agent(app);

    const registered = await agent.post('/api/auth/register').send({
      username: 'route_guard_reader',
      password: 'Password123!',
      timezone: 'Asia/Kolkata'
    });
    expect(registered.status).toBe(201);

    const kural = await agent.get('/api/kurals/1');
    expect(kural.status).toBe(200);
    expect(kural.body.kural.number).toBe(1);

    expect((await agent.get('/api/kurals/validation')).status).toBe(200);
    expect((await agent.get('/api/sections')).status).toBe(200);
    expect((await agent.get('/api/chapters')).status).toBe(200);
    expect((await agent.get('/api/chapters/1/kurals')).status).toBe(200);
  });
});
