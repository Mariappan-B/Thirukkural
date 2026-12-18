import request from 'supertest';
import {expect, it} from 'vitest';
import {createApp} from '../src/app.js';
import {createInMemoryPrisma} from './helpers/inMemoryPrisma.js';

it('defaults to Tamil and restores the saved language after login', async () => {
  const app = createApp({prisma: createInMemoryPrisma()});
  const agent = request.agent(app);
  const credentials = {username: 'language_reader', password: 'Password123!'};
  const registration = await agent.post('/api/auth/register').send(credentials);
  expect(registration.status).toBe(201);
  expect(registration.body.user.preferredLanguage).toBe('ta');
  for (const preferredLanguage of ['en', 'tl', 'ta', 'tl']) {
    const response = await agent.patch('/api/auth/language').send({preferredLanguage});
    expect(response.status).toBe(200);
    expect(response.body.preferredLanguage).toBe(preferredLanguage);
  }
  const invalid = await agent.patch('/api/auth/language').send({preferredLanguage: 'fr'});
  expect(invalid.status).toBe(400);
  await agent.post('/api/auth/logout');
  const login = await agent.post('/api/auth/login').send(credentials);
  expect(login.status).toBe(200);
  expect(login.body.user.preferredLanguage).toBe('tl');
  const me = await agent.get('/api/auth/me');
  expect(me.body.user.preferredLanguage).toBe('tl');
});
