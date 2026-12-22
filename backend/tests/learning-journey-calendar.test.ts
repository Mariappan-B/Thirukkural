import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { createInMemoryPrisma } from './helpers/inMemoryPrisma.js';

function makeClock(isoStart: string) {
  let current = new Date(isoStart);
  return {
    now: () => new Date(current.getTime()),
    set: (iso: string) => {
      current = new Date(iso);
    },
    advanceDays: (days: number) => {
      current = new Date(current.getTime() + days * 86_400_000);
    }
  };
}

function setup() {
  const clock = makeClock('2026-12-01T04:00:00.000Z'); // 2026-12-01 09:30 IST
  const prisma = createInMemoryPrisma();
  const app = createApp({ prisma, clock: clock.now });
  return { app, prisma, clock };
}

const credentials = { username: 'journey_reader', password: 'Password123!' };

describe('Learning journey & visual calendar', () => {
  it('builds the 133-chapter map with truthful chapter states and unlock dates', async () => {
    const { app } = setup();
    const agent = request.agent(app);
    await agent.post('/api/auth/register').send(credentials);

    const journey = await agent.get('/api/journey');
    expect(journey.status).toBe(200);
    expect(journey.body.totalChapters).toBe(133);
    expect(journey.body.totalKurals).toBe(1330);
    expect(journey.body.chapters).toHaveLength(133);
    expect(journey.body.sections.map((s: any) => s.chapterCount)).toEqual([38, 70, 25]);
    expect(journey.body.sections.reduce((sum: number, s: any) => sum + s.chapterCount, 0)).toBe(133);
    expect(journey.body.todayKuralNumber).toBe(1);
    expect(journey.body.todayChapterNumber).toBe(1);
    expect(journey.body.currentChapterNumber).toBe(1);

    const chapter1 = journey.body.chapters[0];
    expect(chapter1).toMatchObject({
      number: 1,
      nameTa: 'கடவுள் வாழ்த்து',
      totalKurals: 10,
      completedKurals: 0,
      status: 'CURRENT',
      isAssigned: true
    });
    const chapter2 = journey.body.chapters[1];
    expect(chapter2.status).toBe('LOCKED');
    expect(chapter2.unlocksOn).toBe('2026-12-11');
    expect(journey.body.chapters[132].status).toBe('LOCKED');

    // Chapter view: 10 Kurals with authorised-commentary slots, only assigned Kural can be completed.
    const detail = await agent.get('/api/journey/chapters/1');
    expect(detail.status).toBe(200);
    expect(detail.body.chapter).toMatchObject({
      number: 1,
      nameTa: 'கடவுள் வாழ்த்து',
      totalKurals: 10,
      completedKurals: 0,
      status: 'CURRENT'
    });
    expect(detail.body.kurals).toHaveLength(10);
    expect(detail.body.kurals[0].number).toBe(1);
    expect(detail.body.kurals[0].explanations.map((e: any) => e.author)).toEqual([
      'PARIMELAZHAGAR',
      'MANAKKUDAVAR'
    ]);
    expect(detail.body.kurals[0].reading).toMatchObject({
      isAssigned: true,
      canComplete: true,
      completed: false,
      isToday: true
    });
    expect(detail.body.kurals[1].reading).toMatchObject({
      isAssigned: false,
      canComplete: false,
      completed: false
    });
    // Never fabricate commentary text.
    for (const explanation of detail.body.kurals[0].explanations) {
      expect(explanation.textTa).toBeNull();
      expect(explanation.rightsVerified).toBe(false);
    }

    // A locked chapter can still be read in the library-style chapter view, but cannot be completed.
    const lockedDetail = await agent.get('/api/journey/chapters/2');
    expect(lockedDetail.status).toBe(200);
    expect(lockedDetail.body.chapter.status).toBe('LOCKED');
    expect(lockedDetail.body.kurals).toHaveLength(10);
    expect(lockedDetail.body.kurals.every((k: any) => k.reading.canComplete === false)).toBe(true);

    // Validation and authentication.
    expect((await agent.get('/api/journey/chapters/999')).status).toBe(400);
    expect((await agent.get('/api/journey/chapters/abc')).status).toBe(400);
    const unauthenticated = await request(app).get('/api/journey');
    expect(unauthenticated.status).toBe(401);
  });

  it('updates chapter progress after completion and as days advance', async () => {
    const { app, clock } = setup();
    const agent = request.agent(app);
    await agent.post('/api/auth/register').send(credentials);

    const today = await agent.get('/api/kurals/today');
    const complete = await agent.post('/api/readings/complete').send({
      assignmentId: today.body.assignment.id
    });
    expect(complete.status).toBe(201);

    const journeyAfterOne = await agent.get('/api/journey');
    expect(journeyAfterOne.body.completedKurals).toBe(1);
    expect(journeyAfterOne.body.todayCompleted).toBe(true);
    expect(journeyAfterOne.body.chapters[0].completedKurals).toBe(1);
    expect(journeyAfterOne.body.chapters[0].status).toBe('CURRENT');

    clock.advanceDays(10); // 2026-12-11 IST, Day 11 -> Kural 11, Chapter 2
    const journeyLater = await agent.get('/api/journey');
    expect(journeyLater.body.todayKuralNumber).toBe(11);
    expect(journeyLater.body.todayChapterNumber).toBe(2);
    expect(journeyLater.body.currentChapterNumber).toBe(2);
    expect(journeyLater.body.chapters[0]).toMatchObject({
      number: 1,
      completedKurals: 1,
      status: 'AVAILABLE',
      isAssigned: true
    });
    expect(journeyLater.body.chapters[1]).toMatchObject({
      number: 2,
      status: 'CURRENT',
      isAssigned: true
    });
    expect(journeyLater.body.chapters[2].status).toBe('LOCKED');
    expect(journeyLater.body.chapters[2].unlocksOn).toBe('2026-12-21');

    const chapter2 = await agent.get('/api/journey/chapters/2');
    expect(chapter2.body.chapter.status).toBe('CURRENT');
    expect(chapter2.body.kurals[0].number).toBe(11);
    expect(chapter2.body.kurals[0].reading).toMatchObject({
      isAssigned: true,
      isToday: true,
      canComplete: true
    });
    expect(chapter2.body.kurals[1].reading.isAssigned).toBe(false);
  });

  it('produces a truthful monthly calendar with missed recovery and non-rewritten timestamps', async () => {
    const { app, clock } = setup();
    const agent = request.agent(app);
    await agent.post('/api/auth/register').send(credentials);

    const today = await agent.get('/api/kurals/today');
    const day1Complete = await agent.post('/api/readings/complete').send({
      assignmentId: today.body.assignment.id
    });
    expect(day1Complete.status).toBe(201);
    const originalCompletedAt = day1Complete.body.completion.completedAt;
    const originalCompletedDate = day1Complete.body.completion.completedDate;

    clock.set('2026-12-11T04:00:00.000Z'); // 2026-12-11 09:30 IST
    const calendar = await agent.get('/api/readings/calendar?month=2026-12');
    expect(calendar.status).toBe(200);
    expect(calendar.body.month).toBe('2026-12');
    expect(calendar.body.todayDate).toBe('2026-12-11');
    expect(calendar.body.timezone).toBe('Asia/Kolkata');
    expect(calendar.body.days).toHaveLength(31);
    expect(calendar.body.days[0]).toMatchObject({
      date: '2026-12-01',
      status: 'COMPLETED_ON_TIME',
      wasOnTime: true,
      kuralNumber: 1,
      completedDate: '2026-12-01'
    });
    expect(calendar.body.days[1]).toMatchObject({
      date: '2026-12-02',
      status: 'MISSED',
      kuralNumber: 2,
      completedDate: null
    });
    expect(calendar.body.days[10]).toMatchObject({
      date: '2026-12-11',
      status: 'TODAY_PENDING',
      isToday: true,
      kuralNumber: 11
    });
    expect(calendar.body.days[11]).toMatchObject({
      date: '2026-12-12',
      status: 'FUTURE',
      isFuture: true,
      kuralNumber: null
    });
    expect(calendar.body.stats).toMatchObject({
      currentStreak: 0,
      longestStreak: 1,
      totalCompletedDays: 1,
      totalMissedDays: 9,
      monthlyCompletedDays: 1,
      monthlyScheduledDays: 11
    });
    expect(calendar.body.stats.monthlyCompletionPercent).toBe(9.1);
    expect(calendar.body.stats.overallConsistencyPercent).toBe(9.1);

    // Recover a missed day (allowed by existing rules; does not restore a broken streak).
    const day2 = calendar.body.days[1];
    const recovered = await agent.post('/api/readings/complete').send({
      assignmentId: day2.assignmentId
    });
    expect(recovered.status).toBe(201);
    expect(recovered.body.completion).toMatchObject({
      assignedDate: '2026-12-02',
      completedDate: '2026-12-11',
      wasOnTime: false
    });
    expect(recovered.body.streak.currentStreak).toBe(0);
    expect(recovered.body.streak.longestStreak).toBe(1);

    const afterRecovery = await agent.get('/api/readings/calendar?month=2026-12');
    expect(afterRecovery.body.days[1]).toMatchObject({
      status: 'COMPLETED_LATE',
      wasOnTime: false,
      completedDate: '2026-12-11'
    });
    // Day 1's stored completion is never rewritten by later recovery or recalculation.
    expect(afterRecovery.body.days[0].completedAt).toBe(originalCompletedAt);
    expect(afterRecovery.body.days[0].completedDate).toBe(originalCompletedDate);
    expect(afterRecovery.body.stats).toMatchObject({
      totalCompletedDays: 2,
      totalMissedDays: 8,
      currentStreak: 0,
      longestStreak: 1
    });

    // Duplicate recovery rejected.
    const duplicate = await agent.post('/api/readings/complete').send({
      assignmentId: day2.assignmentId
    });
    expect(duplicate.status).toBe(409);
    expect((await agent.get('/api/readings/calendar?month=2026-13')).status).toBe(400);
  });

  it('uses the reader timezone for calendar today boundaries', async () => {
    const { app, clock } = setup();
    const agent = request.agent(app);
    // 2026-12-01 18:30 UTC is 2026-12-02 in Asia/Kolkata but still 2026-12-01 in New York.
    clock.set('2026-12-01T18:30:00.000Z');
    const reg = await agent
      .post('/api/auth/register')
      .send({ ...credentials, username: 'ny_reader', timezone: 'America/New_York' });
    expect(reg.status).toBe(201);
    const calendar = await agent.get('/api/readings/calendar');
    expect(calendar.status).toBe(200);
    expect(calendar.body.month).toBe('2026-12');
    expect(calendar.body.todayDate).toBe('2026-12-01');
    expect(calendar.body.days[0].isToday).toBe(true);
    expect(calendar.body.days[0].status).toBe('TODAY_PENDING');
  });
});
