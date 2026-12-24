import { EventEmitter, once } from 'node:events';
import type { AddressInfo } from 'node:net';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { createApp, type AppDependencies } from '../src/app.js';
import { createCircleEventsHandler } from '../src/routes/circleEvents.js';
import { createCircleEventBus, type CircleEvent, type CircleEventBus } from '../src/services/circleEventBus.js';
import { createSessionRevocationBus } from '../src/services/sessionRevocationBus.js';
import { createInMemoryPrisma } from './helpers/inMemoryPrisma.js';
import { env } from '../src/config/env.js';

function makeClock(isoStart: string) {
  let current = new Date(isoStart);
  return {
    now: () => new Date(current.getTime()),
    advanceHours: (hours: number) => {
      current = new Date(current.getTime() + hours * 60 * 60 * 1000);
    }
  };
}

function setup(deps: AppDependencies = {}) {
  const clock = makeClock('2026-12-01T04:00:00.000Z');
  const prisma = createInMemoryPrisma();
  const app = createApp({ prisma, clock: clock.now, ...deps });
  const bus = app.locals.circleEventBus as CircleEventBus;
  return { app, prisma, clock, bus };
}

function extractCookie(res: request.Response): string {
  const setCookie = res.headers['set-cookie'] as unknown as string[] | undefined;
  const cookie = (setCookie?.[0] ?? '').split(';')[0];
  expect(cookie).toBeTruthy();
  return cookie;
}

async function registerWithCookie(app: any, username: string) {
  const res = await request(app).post('/api/auth/register').send({
    username,
    password: 'Password123!',
    timezone: 'Asia/Kolkata'
  });
  expect(res.status).toBe(201);
  return { cookie: extractCookie(res), user: res.body.user as { id: string; username: string } };
}

async function loginWithCookie(app: any, username: string, password: string): Promise<string> {
  const res = await request(app).post('/api/auth/login').send({ username, password });
  expect(res.status).toBe(200);
  return extractCookie(res);
}

function client(app: any, cookie: string) {
  const withCookie = (req: request.Test) => req.set('Cookie', cookie);
  return {
    get: (path: string) => withCookie(request(app).get(path)),
    post: (path: string) => withCookie(request(app).post(path)),
    patch: (path: string) => withCookie(request(app).patch(path)),
    delete: (path: string) => withCookie(request(app).delete(path))
  };
}

async function waitUntil(predicate: () => boolean, timeoutMs = 2000) {
  const deadline = Date.now() + timeoutMs;
  while (!predicate()) {
    if (Date.now() >= deadline) throw new Error('Timed out waiting for condition');
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
}

interface ParsedSseEvent {
  event: string;
  data: any;
  raw: string;
}

async function openSse(port: number, cookie: string) {
  const controller = new AbortController();
  const response = await fetch(`http://127.0.0.1:${port}/api/circles/events`, {
    headers: { Cookie: cookie, Accept: 'text/event-stream' },
    signal: controller.signal
  });
  const reader = response.body!.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  const queue: ParsedSseEvent[] = [];
  let closed = false;
  const waiters: Array<() => void> = [];
  const notify = () => {
    for (const waiter of waiters.splice(0)) waiter();
  };

  const pump = (async () => {
    try {
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        let boundary = buffer.indexOf('\n\n');
        while (boundary !== -1) {
          const block = buffer.slice(0, boundary);
          buffer = buffer.slice(boundary + 2);
          let eventName = 'message';
          const dataLines: string[] = [];
          for (const line of block.split('\n')) {
            if (line.startsWith('event:')) eventName = line.slice(6).trim();
            else if (line.startsWith('data:')) dataLines.push(line.slice(5).trim());
          }
          if (dataLines.length > 0) {
            const raw = dataLines.join('\n');
            queue.push({ event: eventName, data: JSON.parse(raw), raw });
          } else if (block.trim().startsWith(':')) {
            const raw = block.trim();
            queue.push({ event: 'comment', data: raw, raw });
          }
          notify();
          boundary = buffer.indexOf('\n\n');
        }
      }
    } catch {
      // Aborted by the test client.
    } finally {
      closed = true;
      notify();
    }
  })();

  async function nextEvent(timeoutMs = 3000): Promise<ParsedSseEvent> {
    const deadline = Date.now() + timeoutMs;
    while (true) {
      if (queue.length > 0) return queue.shift()!;
      if (closed) throw new Error('SSE stream closed before an event arrived');
      const remaining = deadline - Date.now();
      if (remaining <= 0) throw new Error('Timed out waiting for SSE event');
      await new Promise<void>((resolve, reject) => {
        let onNotify: () => void = () => undefined;
        const timer = setTimeout(() => {
          const idx = waiters.indexOf(onNotify);
          if (idx >= 0) waiters.splice(idx, 1);
          reject(new Error('Timed out waiting for SSE event'));
        }, remaining);
        onNotify = () => {
          clearTimeout(timer);
          resolve();
        };
        waiters.push(onNotify);
      });
    }
  }

  async function close() {
    controller.abort();
    try {
      await reader.cancel();
    } catch {
      // Already closed.
    }
    await pump;
  }

  return { response, nextEvent, close, queue, isClosed: () => closed };
}

describe('CircleEventBus', () => {
  it('routes events only to subscribed users and unsubscribes cleanly', () => {
    const bus = createCircleEventBus();
    const mariEvents: CircleEvent[] = [];
    const test1Events: CircleEvent[] = [];
    const offMari = bus.subscribe('mari', (event) => mariEvents.push(event));
    const offTest1 = bus.subscribe('test1', (event) => test1Events.push(event));

    expect(bus.subscriberCount('mari')).toBe(1);
    expect(bus.subscriberCount()).toBe(2);

    bus.publish(['mari', 'mari', 'outsider'], {
      type: 'membership.changed',
      circleId: 'circle-1',
      occurredAt: '2026-12-01T04:00:00.000Z'
    });

    expect(mariEvents).toHaveLength(1);
    expect(mariEvents[0]).toMatchObject({
      type: 'membership.changed',
      circleId: 'circle-1',
      occurredAt: '2026-12-01T04:00:00.000Z'
    });
    expect(mariEvents[0]!.id).toBeTruthy();
    expect(test1Events).toHaveLength(0);

    offMari();
    offMari();
    expect(bus.subscriberCount('mari')).toBe(0);
    bus.publish(['mari'], {
      type: 'progress.changed',
      circleId: 'circle-1',
      occurredAt: '2026-12-01T04:01:00.000Z'
    });
    expect(mariEvents).toHaveLength(1);

    offTest1();
    expect(bus.subscriberCount()).toBe(0);
  });

  it('continues delivery to other listeners when one subscriber throws', () => {
    const bus = createCircleEventBus();
    const received: CircleEvent[] = [];
    bus.subscribe('mari', () => {
      throw new Error('broken stream');
    });
    bus.subscribe('mari', (event) => received.push(event));

    expect(() =>
      bus.publish(['mari'], {
        type: 'circle.updated',
        circleId: 'circle-1',
        occurredAt: '2026-12-01T04:00:00.000Z'
      })
    ).not.toThrow();
    expect(received).toHaveLength(1);
  });
});

describe('Reading Circles real-time event publication', () => {
  it('notifies only authorized members for circle, membership, invitation, and progress changes', async () => {
    const { app, bus } = setup();
    const mari = await registerWithCookie(app, 'mari_live');
    const test1 = await registerWithCookie(app, 'test1_live');
    const outsider = await registerWithCookie(app, 'outsider_live');
    const mariApi = client(app, mari.cookie);
    const test1Api = client(app, test1.cookie);

    const mariEvents: CircleEvent[] = [];
    const test1Events: CircleEvent[] = [];
    const outsiderEvents: CircleEvent[] = [];
    const unsubscribeMari = bus.subscribe(mari.user.id, (event) => mariEvents.push(event));
    const unsubscribeTest1 = bus.subscribe(test1.user.id, (event) => test1Events.push(event));
    const unsubscribeOutsider = bus.subscribe(outsider.user.id, (event) =>
      outsiderEvents.push(event)
    );
    const clearEvents = () => {
      mariEvents.length = 0;
      test1Events.length = 0;
      outsiderEvents.length = 0;
    };

    try {
      const createRes = await mariApi.post('/api/circles').send({ name: 'Live Circle' });
      expect(createRes.status).toBe(201);
      const circleId = createRes.body.circle.id as string;
      expect(mariEvents.map((event) => event.type)).toEqual(['circle.updated']);
      expect(test1Events).toEqual([]);
      expect(outsiderEvents).toEqual([]);

      clearEvents();
      const inviteRes = await mariApi
        .post(`/api/circles/${circleId}/invitations`)
        .send({ maxUses: 10, expiresInHours: 168 });
      expect(inviteRes.status).toBe(201);
      const inviteId = inviteRes.body.invitation.id as string;
      const inviteCode = inviteRes.body.invitation.inviteCode as string;
      expect(mariEvents.map((event) => event.type)).toEqual(['invitation.changed']);
      expect(test1Events).toEqual([]);
      expect(outsiderEvents).toEqual([]);

      clearEvents();
      const joinRes = await test1Api.post('/api/circles/join').send({ inviteCode });
      expect(joinRes.status).toBe(200);
      expect(mariEvents.map((event) => event.type).sort()).toEqual([
        'invitation.changed',
        'membership.changed'
      ]);
      expect(test1Events.map((event) => event.type)).toEqual(['membership.changed']);
      expect(outsiderEvents).toEqual([]);

      clearEvents();
      const assignmentId = joinRes.body.circle.currentAssignment.id as string;
      const completeRes = await test1Api
        .post(`/api/circles/${circleId}/complete`)
        .send({ assignmentId });
      expect(completeRes.status).toBe(201);
      expect(mariEvents.map((event) => event.type)).toEqual(['progress.changed']);
      expect(test1Events.map((event) => event.type)).toEqual(['progress.changed']);
      expect(outsiderEvents).toEqual([]);

      clearEvents();
      const updateRes = await mariApi
        .patch(`/api/circles/${circleId}`)
        .send({ name: 'Live Circle Renamed' });
      expect(updateRes.status).toBe(200);
      expect(mariEvents.map((event) => event.type)).toEqual(['circle.updated']);
      expect(test1Events.map((event) => event.type)).toEqual(['circle.updated']);
      expect(outsiderEvents).toEqual([]);

      clearEvents();
      const invite2 = await mariApi
        .post(`/api/circles/${circleId}/invitations`)
        .send({ maxUses: 2 });
      expect(invite2.status).toBe(201);
      expect(mariEvents.map((event) => event.type)).toEqual(['invitation.changed']);
      expect(test1Events).toEqual([]);

      clearEvents();
      const revokeRes = await mariApi.delete(
        `/api/circles/${circleId}/invitations/${invite2.body.invitation.id}`
      );
      expect(revokeRes.status).toBe(200);
      expect(mariEvents.map((event) => event.type)).toEqual(['invitation.changed']);
      expect(test1Events).toEqual([]);

      // Leaving notifies the remaining owner and the departing member's other tabs.
      clearEvents();
      expect((await test1Api.post(`/api/circles/${circleId}/leave`)).status).toBe(200);
      expect(mariEvents.map((event) => event.type)).toEqual(['membership.changed']);
      expect(test1Events.map((event) => event.type)).toEqual(['membership.changed']);
      expect(outsiderEvents).toEqual([]);

      // A departed member receives no further private-circle events.
      clearEvents();
      expect((await mariApi.patch(`/api/circles/${circleId}`).send({ description: 'Owner only' })).status).toBe(200);
      expect(mariEvents.map((event) => event.type)).toEqual(['circle.updated']);
      expect(test1Events).toEqual([]);
      expect(outsiderEvents).toEqual([]);

      // Rejoining restores event delivery.
      clearEvents();
      expect((await test1Api.post('/api/circles/join').send({ inviteCode })).status).toBe(200);
      expect(test1Events.map((event) => event.type)).toEqual(['membership.changed']);
      expect(mariEvents.map((event) => event.type).sort()).toEqual([
        'invitation.changed',
        'membership.changed'
      ]);

      // Removal notifies both the remaining owner and the removed member.
      clearEvents();
      expect((await mariApi.delete(`/api/circles/${circleId}/members/${test1.user.id}`)).status).toBe(200);
      expect(mariEvents.map((event) => event.type)).toEqual(['membership.changed']);
      expect(test1Events.map((event) => event.type)).toEqual(['membership.changed']);
      expect(outsiderEvents).toEqual([]);

      clearEvents();
      expect((await mariApi.patch(`/api/circles/${circleId}`).send({ name: 'Owner again' })).status).toBe(200);
      expect(mariEvents.map((event) => event.type)).toEqual(['circle.updated']);
      expect(test1Events).toEqual([]);
      expect(outsiderEvents).toEqual([]);

      // Rejoin once more, then delete: all active members are informed.
      clearEvents();
      expect((await test1Api.post('/api/circles/join').send({ inviteCode })).status).toBe(200);
      clearEvents();
      expect((await mariApi.delete(`/api/circles/${circleId}`)).status).toBe(200);
      expect(mariEvents.map((event) => event.type)).toEqual(['circle.deleted']);
      expect(test1Events.map((event) => event.type)).toEqual(['circle.deleted']);
      expect(outsiderEvents).toEqual([]);
      expect(mariEvents[0]!.circleId).toBe(circleId);
      expect(mariEvents[0]!.occurredAt).toBeTruthy();
    } finally {
      unsubscribeMari();
      unsubscribeTest1();
      unsubscribeOutsider();
    }
  });
});

describe('Reading Circles SSE endpoint', () => {
  it('requires authentication, streams only the caller’s events, and cleans up on disconnect', async () => {
    const { app, bus } = setup();
    const mari = await registerWithCookie(app, 'mari_sse');
    const test1 = await registerWithCookie(app, 'test1_sse');
    const mariApi = client(app, mari.cookie);

    const unauthorized = await request(app).get('/api/circles/events');
    expect(unauthorized.status).toBe(401);
    expect(unauthorized.headers['content-type']).toContain('application/json');
    expect(bus.subscriberCount()).toBe(0);

    const server = app.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const { port } = server.address() as AddressInfo;

    let mariStream: Awaited<ReturnType<typeof openSse>> | null = null;
    let mariSecondStream: Awaited<ReturnType<typeof openSse>> | null = null;
    let otherStream: Awaited<ReturnType<typeof openSse>> | null = null;
    try {
      mariStream = await openSse(port, mari.cookie);
      // A second tab/device for the same account.
      mariSecondStream = await openSse(port, mari.cookie);
      otherStream = await openSse(port, test1.cookie);

      expect(mariStream.response.status).toBe(200);
      expect(mariStream.response.headers.get('content-type')).toContain('text/event-stream');
      expect(mariStream.response.headers.get('cache-control')).toContain('no-cache, no-transform');
      expect(mariStream.response.headers.get('x-accel-buffering')).toBe('no');
      expect(otherStream.response.status).toBe(200);

      const mariReady = await mariStream.nextEvent();
      expect(mariReady.event).toBe('ready');
      const mariSecondReady = await mariSecondStream.nextEvent();
      expect(mariSecondReady.event).toBe('ready');
      const otherReady = await otherStream.nextEvent();
      expect(otherReady.event).toBe('ready');

      expect(bus.subscriberCount(mari.user.id)).toBe(2);
      expect(bus.subscriberCount(test1.user.id)).toBe(1);

      const createRes = await mariApi.post('/api/circles').send({ name: 'Streamed Circle' });
      expect(createRes.status).toBe(201);
      const circleId = createRes.body.circle.id as string;

      const event = await mariStream.nextEvent();
      expect(event.event).toBe('circle');
      expect(event.data).toMatchObject({
        type: 'circle.updated',
        circleId
      });
      expect(event.data.id).toBeTruthy();
      expect(event.data.occurredAt).toBeTruthy();

      // Every open stream for the account receives the event.
      const secondEvent = await mariSecondStream.nextEvent();
      expect(secondEvent.event).toBe('circle');
      expect(secondEvent.data).toEqual(event.data);

      // Another authenticated account must not receive events for a private circle
      // it does not belong to.
      await new Promise((resolve) => setTimeout(resolve, 75));
      expect(otherStream.queue).toEqual([]);
    } finally {
      await mariStream?.close();
      await mariSecondStream?.close();
      await otherStream?.close();
      await waitUntil(
        () => bus.subscriberCount(mari.user.id) === 0 && bus.subscriberCount(test1.user.id) === 0
      );
      server.closeAllConnections();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });

  it('rejects invalid and expired sessions when opening a stream', async () => {
    const { app, prisma, clock, bus } = setup();
    const store = (prisma as any).__debugStore;

    const invalid = await request(app)
      .get('/api/circles/events')
      .set('Cookie', `${env.SESSION_COOKIE_NAME}=invalid-session-token-0123456789`);
    expect(invalid.status).toBe(401);
    expect(invalid.headers['content-type']).toContain('application/json');
    expect(bus.subscriberCount()).toBe(0);

    const mari = await registerWithCookie(app, 'mari_expired_sse');
    // Move well beyond the session TTL configured by the app.
    clock.advanceHours(24 * 400);
    const expired = await request(app)
      .get('/api/circles/events')
      .set('Cookie', mari.cookie);
    expect(expired.status).toBe(401);
    expect(expired.headers['content-type']).toContain('application/json');
    expect(bus.subscriberCount()).toBe(0);
    expect(store.sessions.some((session: any) => session.userId === mari.user.id)).toBe(false);
  });

  it('closes an already-open stream when an expired session is deleted by auth middleware', async () => {
    const { app, clock, bus } = setup();
    const mari = await registerWithCookie(app, 'mari_expiry_stream_sse');
    const revocationBus = app.locals.sessionRevocationBus;

    const server = app.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const { port } = server.address() as AddressInfo;

    let stream: Awaited<ReturnType<typeof openSse>> | null = null;
    try {
      stream = await openSse(port, mari.cookie);
      expect((await stream.nextEvent()).event).toBe('ready');
      expect(bus.subscriberCount(mari.user.id)).toBe(1);
      expect(revocationBus.subscriberCount()).toBe(1);

      clock.advanceHours(24 * 400);
      const expired = await request(app)
        .get('/api/auth/me')
        .set('Cookie', mari.cookie);
      expect(expired.status).toBe(401);
      expect(expired.headers['content-type']).toContain('application/json');

      await waitUntil(() => stream!.isClosed());
      await waitUntil(
        () =>
          bus.subscriberCount(mari.user.id) === 0 && revocationBus.subscriberCount() === 0
      );

      stream.queue.length = 0;
      bus.publish([mari.user.id], {
        type: 'circle.updated',
        circleId: 'after-expiry',
        occurredAt: '2026-12-01T04:06:00.000Z'
      });
      await new Promise((resolve) => setTimeout(resolve, 35));
      expect(stream.queue).toEqual([]);
    } finally {
      await stream?.close();
      server.closeAllConnections();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });

  it('notifies every session deleted during a racing password change, but not the current session', async () => {
    const { app, prisma } = setup();
    const store = (prisma as any).__debugStore;
    const mari = await registerWithCookie(app, 'mari_race_password_sse');
    const secondCookie = await loginWithCookie(app, 'mari_race_password_sse', 'Password123!');
    expect(secondCookie).toBeTruthy();

    const userSessions = store.sessions.filter(
      (session: any) => session.userId === mari.user.id
    );
    const currentSession = userSessions[0];
    const secondSession = userSessions[1];
    expect(userSessions).toHaveLength(2);

    const revocationBus = app.locals.sessionRevocationBus;
    const concurrentSessionId = 'concurrent-password-session';
    const currentListener = vi.fn();
    const secondListener = vi.fn();
    const concurrentListener = vi.fn();
    revocationBus.subscribe(currentSession.id, currentListener);
    revocationBus.subscribe(secondSession.id, secondListener);
    revocationBus.subscribe(concurrentSessionId, concurrentListener);

    // Simulate a login creating another session just after password change begins
    // enumerating the other sessions (between findMany and deleteMany).
    const sessionClient = (prisma as any).session;
    const originalFindMany = sessionClient.findMany;
    let injected = false;
    sessionClient.findMany = async (args: any) => {
      const rows = await originalFindMany(args);
      if (!injected) {
        injected = true;
        await sessionClient.create({
          data: {
            id: concurrentSessionId,
            tokenHash: 'concurrent-session-token-hash',
            userId: mari.user.id,
            expiresAt: new Date('2027-12-01T00:00:00.000Z')
          }
        });
      }
      return rows;
    };

    try {
      const changed = await request(app)
        .patch('/api/auth/password')
        .set('Cookie', mari.cookie)
        .send({ currentPassword: 'Password123!', newPassword: 'UpdatedPassword456!' });
      expect(changed.status).toBe(200);
    } finally {
      sessionClient.findMany = originalFindMany;
    }

    expect(injected).toBe(true);
    expect(currentListener).not.toHaveBeenCalled();
    expect(secondListener).toHaveBeenCalledTimes(1);
    expect(concurrentListener).toHaveBeenCalledTimes(1);
    expect(store.sessions.map((session: any) => session.id)).toEqual([currentSession.id]);
  });

  it('closes already-open streams when sessions are revoked by password change or logout', async () => {
    const { app, bus } = setup();
    const mari = await registerWithCookie(app, 'mari_revoked_sse');
    const secondCookie = await loginWithCookie(app, 'mari_revoked_sse', 'Password123!');
    const revocationBus = app.locals.sessionRevocationBus;

    const server = app.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const { port } = server.address() as AddressInfo;

    let firstStream: Awaited<ReturnType<typeof openSse>> | null = null;
    let secondStream: Awaited<ReturnType<typeof openSse>> | null = null;
    try {
      firstStream = await openSse(port, mari.cookie);
      secondStream = await openSse(port, secondCookie);
      expect((await firstStream.nextEvent()).event).toBe('ready');
      expect((await secondStream.nextEvent()).event).toBe('ready');
      expect(bus.subscriberCount(mari.user.id)).toBe(2);

      const changed = await request(app)
        .patch('/api/auth/password')
        .set('Cookie', mari.cookie)
        .send({ currentPassword: 'Password123!', newPassword: 'UpdatedPassword456!' });
      expect(changed.status).toBe(200);
      await waitUntil(() => secondStream!.isClosed());
      expect(bus.subscriberCount(mari.user.id)).toBe(1);
      await waitUntil(() => revocationBus.subscriberCount() === 1);

      // The current session remains authorized and keeps receiving events.
      const createRes = await request(app)
        .post('/api/circles')
        .set('Cookie', mari.cookie)
        .send({ name: 'Still Authorized Circle' });
      expect(createRes.status).toBe(201);
      const event = await firstStream.nextEvent();
      expect(event.event).toBe('circle');
      expect(event.data.type).toBe('circle.updated');
      await new Promise((resolve) => setTimeout(resolve, 35));
      expect(secondStream.queue).toEqual([]);

      const logout = await request(app)
        .post('/api/auth/logout')
        .set('Cookie', mari.cookie);
      expect(logout.status).toBe(200);
      await waitUntil(() => firstStream!.isClosed());
      await waitUntil(
        () => bus.subscriberCount(mari.user.id) === 0 && revocationBus.subscriberCount() === 0
      );

      // No events may be delivered after revocation.
      bus.publish([mari.user.id], {
        type: 'circle.updated',
        circleId: 'after-revocation',
        occurredAt: '2026-12-01T04:05:00.000Z'
      });
      await new Promise((resolve) => setTimeout(resolve, 35));
      expect(firstStream.queue).toEqual([]);
      expect(secondStream.queue).toEqual([]);
    } finally {
      await firstStream?.close();
      await secondStream?.close();
      server.closeAllConnections();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });

  it('streams heartbeats and cleans up subscriptions when the maximum stream age is reached', async () => {
    const { app, bus } = setup({ circleSse: { heartbeatMs: 25, maxAgeMs: 140 } });
    const mari = await registerWithCookie(app, 'mari_heartbeat_sse');
    const revocationBus = app.locals.sessionRevocationBus;

    const server = app.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const { port } = server.address() as AddressInfo;

    let stream: Awaited<ReturnType<typeof openSse>> | null = null;
    try {
      stream = await openSse(port, mari.cookie);
      expect((await stream.nextEvent()).event).toBe('ready');

      const heartbeat = await stream.nextEvent();
      expect(heartbeat.event).toBe('comment');
      expect(heartbeat.data).toContain('heartbeat');

      await waitUntil(() => stream!.isClosed());
      await waitUntil(
        () =>
          bus.subscriberCount(mari.user.id) === 0 && revocationBus.subscriberCount() === 0
      );

      // Once the max-age timer closes the stream, later publishes are not queued.
      stream.queue.length = 0;
      bus.publish([mari.user.id], {
        type: 'circle.updated',
        circleId: 'after-max-age',
        occurredAt: '2026-12-01T04:06:00.000Z'
      });
      await new Promise((resolve) => setTimeout(resolve, 35));
      expect(stream.queue).toEqual([]);
    } finally {
      await stream?.close();
      server.closeAllConnections();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });
});

describe('Circle SSE handler resource protection', () => {
  function makeFakeRequest() {
    return {
      authUser: { id: 'user-1' },
      sessionId: 'session-1',
      socket: { setTimeout: vi.fn(), setNoDelay: vi.fn() }
    } as any;
  }

  function makeFakeResponse(writeImpl: (...args: any[]) => boolean) {
    const res: any = new EventEmitter();
    res.status = vi.fn(() => res);
    res.setHeader = vi.fn();
    res.flushHeaders = vi.fn();
    res.writableEnded = false;
    res.destroyed = false;
    res.write = vi.fn(writeImpl);
    res.end = vi.fn(() => {
      res.writableEnded = true;
    });
    res.destroy = vi.fn(() => {
      res.destroyed = true;
    });
    return res;
  }

  it('clears timers, listeners, and subscriptions when the initial write fails', () => {
    vi.useFakeTimers();
    try {
      const eventBus = createCircleEventBus();
      const revocationBus = createSessionRevocationBus();
      const handler = createCircleEventsHandler(eventBus, revocationBus, {
        heartbeatMs: 1000,
        maxAgeMs: 5000
      });
      const res = makeFakeResponse(() => {
        throw new Error('socket write failed');
      });
      const next = vi.fn();

      handler(makeFakeRequest(), res, next);

      expect(next).not.toHaveBeenCalled();
      expect(eventBus.subscriberCount('user-1')).toBe(0);
      expect(revocationBus.subscriberCount('session-1')).toBe(0);
      expect(vi.getTimerCount()).toBe(0);
      expect(res.listenerCount('close')).toBe(0);
      expect(res.listenerCount('error')).toBe(0);
      expect(res.listenerCount('drain')).toBe(0);
      expect(res.end).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it('limits concurrent streams per session and frees the slot on close', () => {
    vi.useFakeTimers();
    try {
      const eventBus = createCircleEventBus();
      const revocationBus = createSessionRevocationBus();
      const handler = createCircleEventsHandler(eventBus, revocationBus, {
        heartbeatMs: 1000,
        maxAgeMs: 5000,
        maxConnectionsPerSession: 1
      });
      const firstRes = makeFakeResponse(() => true);
      const firstNext = vi.fn();
      handler(makeFakeRequest(), firstRes, firstNext);
      expect(firstNext).not.toHaveBeenCalled();
      expect(eventBus.subscriberCount('user-1')).toBe(1);

      const secondRes = makeFakeResponse(() => true);
      const secondNext = vi.fn();
      handler(makeFakeRequest(), secondRes, secondNext);
      expect(secondNext).toHaveBeenCalledTimes(1);
      const error = secondNext.mock.calls[0][0];
      expect(error.statusCode).toBe(429);
      expect(error.code).toBe('TOO_MANY_STREAMS');
      expect(eventBus.subscriberCount('user-1')).toBe(1);

      firstRes.emit('close');
      expect(eventBus.subscriberCount('user-1')).toBe(0);

      const thirdRes = makeFakeResponse(() => true);
      handler(makeFakeRequest(), thirdRes, vi.fn());
      expect(eventBus.subscriberCount('user-1')).toBe(1);
      thirdRes.emit('close');
      expect(eventBus.subscriberCount('user-1')).toBe(0);
      expect(vi.getTimerCount()).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });

  it('skips event writes while backpressured and resumes after drain', () => {
    vi.useFakeTimers();
    try {
      const eventBus = createCircleEventBus();
      const revocationBus = createSessionRevocationBus();
      const handler = createCircleEventsHandler(eventBus, revocationBus, {
        heartbeatMs: 1000,
        maxAgeMs: 5000
      });
      const res = makeFakeResponse(() => false);
      const next = vi.fn();
      handler(makeFakeRequest(), res, next);
      expect(next).not.toHaveBeenCalled();
      // Both initial frames are still attempted.
      expect(res.write).toHaveBeenCalledTimes(2);

      eventBus.publish(['user-1'], {
        type: 'circle.updated',
        circleId: 'backpressure-circle',
        occurredAt: '2026-12-01T04:07:00.000Z'
      });
      expect(res.write).toHaveBeenCalledTimes(2);

      res.emit('drain');
      eventBus.publish(['user-1'], {
        type: 'circle.updated',
        circleId: 'backpressure-circle',
        occurredAt: '2026-12-01T04:08:00.000Z'
      });
      expect(res.write).toHaveBeenCalledTimes(3);

      res.emit('close');
      expect(eventBus.subscriberCount('user-1')).toBe(0);
      expect(vi.getTimerCount()).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });
});
