import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app.js';
import { createInMemoryPrisma } from './helpers/inMemoryPrisma.js';

function makeClock(isoStart: string) {
  let current = new Date(isoStart);
  return {
    now: () => new Date(current.getTime()),
    set: (iso: string) => {
      current = new Date(iso);
    },
    advanceMinutes: (minutes: number) => {
      current = new Date(current.getTime() + minutes * 60_000);
    }
  };
}

function setup(options: { isoStart?: string; pushSender?: any } = {}) {
  const clock = makeClock(options.isoStart ?? '2026-12-01T04:00:00.000Z'); // 09:30 IST
  const prisma = createInMemoryPrisma();
  const pushSender = options.pushSender ?? vi.fn().mockResolvedValue(undefined);
  const app = createApp({
    prisma,
    clock: clock.now,
    pushConfig: null,
    pushSender,
    reminderCronSecret: 'test-cron-secret',
    reminderWindowMinutes: 15,
    reminderFollowupDelayMinutes: 120
  });
  return { app, prisma, clock, pushSender };
}

async function register(agent: request.SuperAgentTest, username = 'notify_reader', extra: any = {}) {
  const res = await agent
    .post('/api/auth/register')
    .send({ username, password: 'Password123!', ...extra });
  expect(res.status).toBe(201);
  return res.body.user;
}

describe('Notification preferences, centre and Web Push', () => {
  it('manages preferences with validation and never leaks secrets', async () => {
    const { app } = setup();
    const agent = request.agent(app);
    await register(agent);

    const initial = await agent.get('/api/notifications/preferences');
    expect(initial.status).toBe(200);
    expect(initial.body.preferences).toMatchObject({
      dailyReminderEnabled: true,
      reminderTime: '20:00',
      timezone: 'Asia/Kolkata',
      secondReminderEnabled: true,
      streakAtRiskEnabled: true,
      completionNotificationsEnabled: true,
      milestoneNotificationsEnabled: true,
      invitationNotificationsEnabled: true,
      groupUpdatesEnabled: true,
      pushEnabled: true,
      quietHoursEnabled: true,
      quietHoursStart: '22:00',
      quietHoursEnd: '07:00',
      pushConfigured: false,
      pushSubscriptionCount: 0
    });

    const updated = await agent.patch('/api/notifications/preferences').send({
      reminderTime: '06:45',
      timezone: 'Asia/Kolkata',
      dailyReminderEnabled: false,
      quietHoursStart: '23:00',
      quietHoursEnd: '06:00'
    });
    expect(updated.status).toBe(200);
    expect(updated.body.preferences).toMatchObject({
      reminderTime: '06:45',
      dailyReminderEnabled: false,
      quietHoursStart: '23:00',
      quietHoursEnd: '06:00'
    });

    expect(
      (await agent.patch('/api/notifications/preferences').send({ reminderTime: '25:00' })).status
    ).toBe(400);
    expect(
      (await agent.patch('/api/notifications/preferences').send({ timezone: 'Mars/Olympus' })).status
    ).toBe(400);
    expect(
      (await agent.patch('/api/notifications/preferences').send({ quietHoursStart: 'nope' })).status
    ).toBe(400);

    const pushConfig = await agent.get('/api/notifications/push/config');
    expect(pushConfig.status).toBe(200);
    expect(pushConfig.body).toEqual({ enabled: false, publicKey: null });
    expect(JSON.stringify(pushConfig.body)).not.toContain('private');
  });

  it('creates a completion notification, supports read/all-read and enforces ownership', async () => {
    const { app } = setup();
    const agent = request.agent(app);
    const other = request.agent(app);
    await register(agent);
    await register(other, 'other_reader');

    const today = await agent.get('/api/kurals/today');
    const complete = await agent.post('/api/readings/complete').send({
      assignmentId: today.body.assignment.id
    });
    expect(complete.status).toBe(201);

    const list = await agent.get('/api/notifications');
    expect(list.status).toBe(200);
    expect(list.body.unreadCount).toBe(1);
    expect(list.body.items).toHaveLength(1);
    const notification = list.body.items[0];
    expect(notification).toMatchObject({
      type: 'READING_COMPLETED',
      titleKey: 'Reading recorded',
      bodyKey: "Today's Kural is complete. Your consistency is growing steadily.",
      linkPath: '/history',
      isRead: false,
      localDate: '2026-12-01'
    });
    expect(notification.params).toMatchObject({ kuralNumber: 1, date: '2026-12-01' });

    // Another reader cannot mark or see it.
    expect((await other.post(`/api/notifications/${notification.id}/read`)).status).toBe(404);
    expect((await other.get('/api/notifications')).body.items).toHaveLength(0);

    const read = await agent.post(`/api/notifications/${notification.id}/read`);
    expect(read.status).toBe(200);
    expect(read.body.unreadCount).toBe(0);
    expect(read.body.notification.isRead).toBe(true);
    const firstReadAt = read.body.notification.readAt;
    const readAgain = await agent.post(`/api/notifications/${notification.id}/read`);
    expect(readAgain.body.notification.readAt).toBe(firstReadAt);

    expect((await agent.get('/api/notifications/unread-count')).body.unreadCount).toBe(0);
    expect((await request(app).get('/api/notifications')).status).toBe(401);
  });

  it('marks all notifications read and respects disabled completion notifications', async () => {
    const { app, clock } = setup();
    const agent = request.agent(app);
    await register(agent);
    await agent.patch('/api/notifications/preferences').send({
      completionNotificationsEnabled: false,
      milestoneNotificationsEnabled: false
    });

    const today = await agent.get('/api/kurals/today');
    await agent.post('/api/readings/complete').send({ assignmentId: today.body.assignment.id });
    expect((await agent.get('/api/notifications')).body.items).toHaveLength(0);

    await agent.patch('/api/notifications/preferences').send({
      completionNotificationsEnabled: true,
      milestoneNotificationsEnabled: true
    });
    clock.set('2026-12-02T04:00:00.000Z');
    const day2 = await agent.get('/api/kurals/today');
    await agent.post('/api/readings/complete').send({ assignmentId: day2.body.assignment.id });
    const list = await agent.get('/api/notifications');
    expect(list.body.unreadCount).toBeGreaterThanOrEqual(1);
    const readAll = await agent.post('/api/notifications/read-all');
    expect(readAll.status).toBe(200);
    expect(readAll.body.unreadCount).toBe(0);
    expect((await agent.get('/api/notifications/unread-count')).body.unreadCount).toBe(0);
  });
});

describe('Reminder scheduling rules', () => {
  it('delivers timezone-correct, deduplicated primary and follow-up reminders and cancels on completion', async () => {
    const { app, clock } = setup();
    const agent = request.agent(app);
    await register(agent);
    const prefs = await agent.patch('/api/notifications/preferences').send({
      reminderTime: '09:30',
      secondReminderEnabled: true,
      quietHoursEnabled: false,
      completionNotificationsEnabled: false,
      milestoneNotificationsEnabled: false
    });
    expect(prefs.status).toBe(200);

    // External cron endpoint requires the configured secret.
    expect((await request(app).post('/api/internal/reminders/run')).status).toBe(401);
    expect(
      (
        await request(app)
          .post('/api/internal/reminders/run')
          .set('x-cron-secret', 'wrong-secret')
      ).status
    ).toBe(401);

    // 09:35 IST — inside the 15-minute dispatch window.
    clock.set('2026-12-01T04:05:00.000Z');
    const firstRun = await request(app)
      .post('/api/internal/reminders/run')
      .set('x-cron-secret', 'test-cron-secret');
    expect(firstRun.status).toBe(200);
    expect(firstRun.body.createdCount).toBe(1);

    const again = await request(app)
      .post('/api/internal/reminders/run')
      .set('x-cron-secret', 'test-cron-secret');
    expect(again.body.createdCount).toBe(0); // duplicate prevention

    const afterPrimary = await agent.get('/api/notifications');
    expect(afterPrimary.body.items).toHaveLength(1);
    expect(afterPrimary.body.items[0]).toMatchObject({
      type: 'DAILY_REMINDER',
      titleKey: "Today's Kural is waiting",
      localDate: '2026-12-01',
      linkPath: '/'
    });

    // 11:35 IST — follow-up reminder 120 minutes after the primary reminder.
    clock.set('2026-12-01T06:05:00.000Z');
    const followupRun = await request(app)
      .post('/api/internal/reminders/run')
      .set('x-cron-secret', 'test-cron-secret');
    expect(followupRun.body.createdCount).toBe(1);
    const followupAgain = await request(app)
      .post('/api/internal/reminders/run')
      .set('x-cron-secret', 'test-cron-secret');
    expect(followupAgain.body.createdCount).toBe(0);

    const afterFollowup = await agent.get('/api/notifications');
    expect(afterFollowup.body.items.map((n: any) => n.type).sort()).toEqual([
      'DAILY_REMINDER',
      'INCOMPLETE_REMINDER'
    ]);

    // Completing today's reading cancels unread pending reminders for today.
    const today = await agent.get('/api/kurals/today');
    await agent.post('/api/readings/complete').send({ assignmentId: today.body.assignment.id });
    const afterCompletion = await agent.get('/api/notifications');
    expect(afterCompletion.body.items).toHaveLength(0);

    // Next day: reminders are evaluated fresh for the new local date.
    clock.set('2026-12-02T04:05:00.000Z');
    const nextDayRun = await request(app)
      .post('/api/internal/reminders/run')
      .set('x-cron-secret', 'test-cron-secret');
    expect(nextDayRun.body.createdCount).toBe(1);
    const nextDayList = await agent.get('/api/notifications');
    expect(nextDayList.body.items).toHaveLength(1);
    expect(nextDayList.body.items[0]).toMatchObject({
      type: 'DAILY_REMINDER',
      localDate: '2026-12-02',
      params: { kuralNumber: 2, date: '2026-12-02' }
    });
    expect(nextDayList.body.items.some((n: any) => n.localDate === '2026-12-01')).toBe(false);
  });

  it('does not remind completed days, respects quiet hours, and labels streak-at-risk when relevant', async () => {
    const { app, clock } = setup();
    const agent = request.agent(app);
    await register(agent, 'quiet_reader');
    await agent.patch('/api/notifications/preferences').send({
      reminderTime: '09:30',
      quietHoursEnabled: false,
      secondReminderEnabled: false
    });

    // Complete Day 1 before the reminder window.
    clock.set('2026-12-01T04:00:00.000Z');
    const day1 = await agent.get('/api/kurals/today');
    await agent.post('/api/readings/complete').send({ assignmentId: day1.body.assignment.id });

    clock.set('2026-12-01T04:05:00.000Z');
    const doneRun = await request(app)
      .post('/api/internal/reminders/run')
      .set('x-cron-secret', 'test-cron-secret');
    expect(doneRun.body.createdCount).toBe(0);

    // Day 2 completed too, establishing a 2-day streak. Day 3 reminder becomes STREAK_AT_RISK.
    clock.set('2026-12-02T04:05:00.000Z');
    const day2 = await agent.get('/api/kurals/today');
    await agent.post('/api/readings/complete').send({ assignmentId: day2.body.assignment.id });
    await agent.get('/api/notifications/read-all');

    clock.set('2026-12-03T04:05:00.000Z');
    const riskRun = await request(app)
      .post('/api/internal/reminders/run')
      .set('x-cron-secret', 'test-cron-secret');
    expect(riskRun.body.createdCount).toBe(1);
    const list = await agent.get('/api/notifications');
    const risk = list.body.items.find((n: any) => n.type === 'STREAK_AT_RISK');
    expect(risk).toBeTruthy();
    expect(risk.titleKey).toBe('Your reading streak is at risk');
    expect(risk.params).toMatchObject({ streak: 2 });
    expect(risk.linkPath).toBe('/');

    // Quiet hours block delivery.
    const quietAgent = request.agent(app);
    await register(quietAgent, 'night_reader', { timezone: 'Asia/Kolkata' });
    clock.set('2026-12-03T16:30:00.000Z'); // 22:00 IST
    await quietAgent.patch('/api/notifications/preferences').send({
      reminderTime: '22:00',
      quietHoursEnabled: true,
      quietHoursStart: '22:00',
      quietHoursEnd: '07:00'
    });
    const beforeQuiet = (await quietAgent.get('/api/notifications')).body.items.length;
    clock.set('2026-12-03T16:35:00.000Z'); // 22:05 IST
    await request(app)
      .post('/api/internal/reminders/run')
      .set('x-cron-secret', 'test-cron-secret');
    const afterQuiet = (await quietAgent.get('/api/notifications')).body.items.length;
    expect(afterQuiet).toBe(beforeQuiet);
  });

  it('delivers localized Web Push, removes invalid subscriptions, and stores subscriptions securely', async () => {
    const pushSender = vi.fn().mockResolvedValue(undefined);
    const { app, clock } = setup({ pushSender });
    const agent = request.agent(app);
    await register(agent, 'push_reader', { preferredLanguage: 'en' });
    await agent.patch('/api/notifications/preferences').send({
      reminderTime: '09:30',
      quietHoursEnabled: false,
      secondReminderEnabled: false
    });

    // Invalid endpoints are rejected.
    const insecure = await agent.post('/api/notifications/push/subscribe').send({
      endpoint: 'http://insecure.example.test/push',
      keys: { p256dh: 'a'.repeat(40), auth: 'b'.repeat(20) }
    });
    expect(insecure.status).toBe(400);

    const subscription = {
      endpoint: 'https://push.example.test/subscription/abc',
      keys: { p256dh: 'a'.repeat(40), auth: 'b'.repeat(20) }
    };
    const saved = await agent.post('/api/notifications/push/subscribe').send(subscription);
    expect(saved.status).toBe(201);
    expect(saved.body.preferences.pushSubscriptionCount).toBe(1);

    clock.set('2026-12-01T04:05:00.000Z');
    const run = await request(app)
      .post('/api/internal/reminders/run')
      .set('x-cron-secret', 'test-cron-secret');
    expect(run.body.createdCount).toBe(1);
    expect(pushSender).toHaveBeenCalledTimes(1);
    const [sentSub, payload] = pushSender.mock.calls[0]!;
    expect(sentSub.endpoint).toBe(subscription.endpoint);
    const parsed = JSON.parse(payload);
    expect(parsed).toMatchObject({
      title: "Today's Kural is waiting",
      body: "A new day, a new Kural. Take a quiet moment for today's Thirukkural.",
      url: '/'
    });
    expect(payload).not.toContain('test-cron-secret');
    expect(payload).not.toContain('privateKey');

    // Unsubscribe removes the stored subscription.
    const removed = await agent
      .post('/api/notifications/push/unsubscribe')
      .send({ endpoint: subscription.endpoint });
    expect(removed.status).toBe(200);
    expect(removed.body.preferences.pushSubscriptionCount).toBe(0);

    // Re-subscribe and simulate a permanent 410 Gone response: the row must be deleted.
    await agent.post('/api/notifications/push/subscribe').send({
      endpoint: 'https://push.example.test/subscription/gone',
      keys: { p256dh: 'c'.repeat(40), auth: 'd'.repeat(20) }
    });
    pushSender.mockRejectedValueOnce(Object.assign(new Error('Gone'), { statusCode: 410 }));
    clock.set('2026-12-02T04:05:00.000Z');
    await request(app)
      .post('/api/internal/reminders/run')
      .set('x-cron-secret', 'test-cron-secret');
    const prefs = await agent.get('/api/notifications/preferences');
    expect(prefs.body.preferences.pushSubscriptionCount).toBe(0);
  });
});
