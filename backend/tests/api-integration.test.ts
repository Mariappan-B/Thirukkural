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

describe('Authentication & security', () => {
  it('registers with Argon2id, sets HTTP-only cookie, rejects duplicate username, handles logout and password change', async () => {
    const { app, prisma } = setup();
    const agent = request.agent(app);

    const reg = await agent.post('/api/auth/register').send({
      username: 'AnbuTamil',
      password: 'StrongPassword123!'
    });
    expect(reg.status).toBe(201);
    expect(reg.body.user.username).toBe('AnbuTamil');
    const setCookieHeader = String(reg.headers['set-cookie'] ?? '');
    expect(setCookieHeader.toLowerCase()).toContain('httponly');

    // Verify Argon2id hash (never plaintext)
    const dbUser = (prisma as any).__debugStore.users[0];
    expect(dbUser.passwordHash).toMatch(/^\$argon2id\$/);
    expect(dbUser.passwordHash).not.toContain('StrongPassword123!');

    // Case-insensitive duplicate rejected
    const dup = await request(app).post('/api/auth/register').send({
      username: 'anbutamil',
      password: 'AnotherPassword123!'
    });
    expect(dup.status).toBe(409);

    // Wrong password rejected
    const badLogin = await request(app).post('/api/auth/login').send({
      username: 'AnbuTamil',
      password: 'WrongPassword!'
    });
    expect(badLogin.status).toBe(401);

    // Authenticated /me succeeds
    const me = await agent.get('/api/auth/me');
    expect(me.status).toBe(200);
    expect(me.body.user.username).toBe('AnbuTamil');

    // Second session revoked when changing password
    const secondAgent = request.agent(app);
    await secondAgent.post('/api/auth/login').send({
      username: 'AnbuTamil',
      password: 'StrongPassword123!'
    });

    const changePw = await agent.patch('/api/auth/password').send({
      currentPassword: 'StrongPassword123!',
      newPassword: 'UpdatedPassword456!'
    });
    expect(changePw.status).toBe(200);

    const revokedMe = await secondAgent.get('/api/auth/me');
    expect(revokedMe.status).toBe(401);

    // Logout clears session
    const logout = await agent.post('/api/auth/logout');
    expect(logout.status).toBe(200);
    const afterLogout = await agent.get('/api/auth/me');
    expect(afterLogout.status).toBe(401);
  });

  it('rejects cross-origin state-changing requests via CSRF origin check', async () => {
    const { app } = setup();
    const res = await request(app)
      .post('/api/auth/register')
      .set('Origin', 'https://evil.example.com')
      .send({ username: 'victim1', password: 'Password123!' });
    expect(res.status).toBe(403);
  });
});

describe('Individual sequential daily reading & streaks (all 9 scenarios)', () => {
  it('enforces sequential Kural assignment, streak rules, missed recovery, library isolation, and Day 1330 end state', async () => {
    const { app, clock } = setup();
    const agent = request.agent(app);

    await agent.post('/api/auth/register').send({
      username: 'reader_one',
      password: 'Password123!',
      timezone: 'Asia/Kolkata'
    });

    // 7. Library browsing does NOT complete reading or update streak
    const lib = await agent.get('/api/kurals/1');
    expect(lib.status).toBe(200);
    expect(lib.body.kural.number).toBe(1);
    expect(lib.body.kural.explanations.map((e: any) => e.author)).toEqual([
      'PARIMELAZHAGAR',
      'MANAKKUDAVAR'
    ]);
    expect(lib.body.kural.explanations[0]).toMatchObject({
      authorLabelTa: 'பரிமேலழகர் உரை',
      sourceName: 'Tamil Wikisource',
      licenseName: 'CC BY-SA 4.0',
      shareAlikeRequired: true,
      rightsVerified: false
    });
    expect(lib.body.kural.explanations[1]).toMatchObject({
      authorLabelTa: 'மணக்குடவர் உரை',
      sourceName: 'Project Madurai',
      headerRetained: false,
      rightsVerified: false
    });

    // 1. New user receives Kural 1
    let today = await agent.get('/api/kurals/today');
    expect(today.status).toBe(200);
    expect(today.body.assignment.kural.number).toBe(1);
    expect(today.body.streak.currentStreak).toBe(0);
    const day1Id = today.body.assignment.id;

    // 3. Completing today's reading updates streak
    const complete1 = await agent.post('/api/readings/complete').send({ assignmentId: day1Id });
    expect(complete1.status).toBe(201);
    expect(complete1.body.streak.currentStreak).toBe(1);
    expect(complete1.body.streak.longestStreak).toBe(1);

    // 4. Duplicate completion rejected
    const dup1 = await agent.post('/api/readings/complete').send({ assignmentId: day1Id });
    expect(dup1.status).toBe(409);

    // Unassigned library Kural rejected
    const libComplete = await agent.post('/api/readings/complete').send({ kuralNumber: 500 });
    expect(libComplete.status).toBe(404);

    // 2. Next scheduled day across midnight IST rollover receives Kural 2
    clock.set('2026-12-01T18:35:00.000Z'); // 2026-12-02 00:05 IST
    today = await agent.get('/api/kurals/today');
    expect(today.body.todayDate).toBe('2026-12-02');
    expect(today.body.assignment.kural.number).toBe(2);
    expect(today.body.streak.currentStreak).toBe(1); // still alive from yesterday

    // Complete Day 2 -> streak becomes 2
    const complete2 = await agent.post('/api/readings/complete').send({
      assignmentId: today.body.assignment.id
    });
    expect(complete2.body.streak.currentStreak).toBe(2);
    expect(complete2.body.streak.longestStreak).toBe(2);

    // 5. Skip Day 3 and Day 4 -> jump to Day 5 (2026-12-05 IST)
    clock.set('2026-12-05T04:00:00.000Z');
    today = await agent.get('/api/kurals/today');
    expect(today.body.assignment.kural.number).toBe(5);
    expect(today.body.streak.currentStreak).toBe(0); // broken!
    expect(today.body.streak.longestStreak).toBe(2); // preserved!
    expect(today.body.pendingReadings.map((p: any) => p.kuralNumber)).toEqual([3, 4]);

    // 6. Completing old missed readings (3 & 4) does NOT restore broken streak
    // 8. Multiple pending readings can be completed in one day with preserved assignment dates
    const rec3 = await agent.post('/api/readings/complete').send({
      assignmentId: today.body.pendingReadings[0].assignmentId
    });
    expect(rec3.status).toBe(201);
    expect(rec3.body.completion.assignedDate).toBe('2026-12-03');
    expect(rec3.body.completion.completedDate).toBe('2026-12-05');
    expect(rec3.body.completion.wasOnTime).toBe(false);
    expect(rec3.body.streak.currentStreak).toBe(0);

    const rec4 = await agent.post('/api/readings/complete').send({
      assignmentId: today.body.pendingReadings[1].assignmentId
    });
    expect(rec4.status).toBe(201);
    expect(rec4.body.streak.currentStreak).toBe(0);
    expect(rec4.body.streak.totalCompleted).toBe(4);

    // Completing today (Day 5) gives streak of ONLY 1 (not 3!)
    const rec5 = await agent.post('/api/readings/complete').send({
      assignmentId: today.body.assignment.id
    });
    expect(rec5.body.streak.currentStreak).toBe(1);
    expect(rec5.body.streak.longestStreak).toBe(2);
    expect(rec5.body.streak.totalCompleted).toBe(5);

    // 9. Journey ends cleanly after Day 1330 without restarting
    // (Re-authenticate since the 30-day session cookie expires across 3.6 years)
    clock.advanceDays(1330);
    expect((await agent.get('/api/kurals/today')).status).toBe(401);
    await agent.post('/api/auth/login').send({
      username: 'reader_one',
      password: 'Password123!'
    });
    const ended = await agent.get('/api/kurals/today');
    expect(ended.status).toBe(200);
    expect(ended.body.journeyEnded).toBe(true);
    expect(ended.body.journeyDayNumber).toBe(1330);
    expect(ended.body.assignment).toBeNull();
    expect(ended.body.journeyCompleted).toBe(false); // pending Kurals remain unread
  });
});

describe('Private reading circles — Option B & snapshots (all 14 scenarios)', () => {
  it('enforces shared journey, hashed invites, isolation, group streak, deterministic snapshots, and permissions', async () => {
    const { app, prisma, clock } = setup();

    const owner = request.agent(app);
    const memberB = request.agent(app);
    const memberC = request.agent(app);
    const outsider = request.agent(app);

    await owner.post('/api/auth/register').send({ username: 'owner_a', password: 'Password123!' });
    await memberB.post('/api/auth/register').send({ username: 'member_b', password: 'Password123!' });
    await memberC.post('/api/auth/register').send({ username: 'member_c', password: 'Password123!' });
    await outsider.post('/api/auth/register').send({ username: 'outsider_x', password: 'Password123!' });

    // 1. Owner creates Circle 1 on Day 1
    const c1Res = await owner.post('/api/circles').send({ name: 'Family Morning Kural' });
    expect(c1Res.status).toBe(201);
    const c1Id = c1Res.body.circle.id;
    expect(c1Res.body.circle.currentDayNumber).toBe(1);

    // 2. Owner creates invitation; raw code NOT stored in DB
    const invRes = await owner.post(`/api/circles/${c1Id}/invitations`).send({ expiresInHours: 100 });
    expect(invRes.status).toBe(201);
    const rawCode = invRes.body.invitation.inviteCode;
    const storedInv = (prisma as any).__debugStore.circleInvitations[0];
    expect(storedInv.tokenHash).not.toBe(rawCode);
    expect(storedInv.tokenHash).toHaveLength(64);

    // Member B joins on Day 1
    const joinB = await memberB.post('/api/circles/join').send({ inviteCode: rawCode });
    expect(joinB.status).toBe(200);
    expect(joinB.body.circle.activeMemberCount).toBe(2);

    // 4. Duplicate membership prevented
    const dupJoinB = await memberB.post('/api/circles/join').send({ inviteCode: rawCode });
    expect(dupJoinB.status).toBe(409);

    // 13. Non-owner cannot invite, remove, update, or delete
    expect((await memberB.post(`/api/circles/${c1Id}/invitations`).send({})).status).toBe(403);
    expect((await memberB.patch(`/api/circles/${c1Id}`).send({ name: 'Hack' })).status).toBe(403);
    expect((await memberB.delete(`/api/circles/${c1Id}`)).status).toBe(403);

    // 7. Outsider cannot view private circle
    expect((await outsider.get(`/api/circles/${c1Id}`)).status).toBe(403);

    // Day 1: Both owner & member B complete Circle 1 -> group streak = 1
    // 10. Individual streak stays 0 (independent of circle completion!)
    const day1Detail = await owner.get(`/api/circles/${c1Id}`);
    const day1AssignId = day1Detail.body.circle.currentAssignment.id;

    await owner.post(`/api/circles/${c1Id}/complete`).send({ assignmentId: day1AssignId });
    const afterOne = await owner.get(`/api/circles/${c1Id}`);
    expect(afterOne.body.circle.todayProgress.completedCount).toBe(1);
    expect(afterOne.body.circle.todayProgress.eligibleCount).toBe(2);
    expect(afterOne.body.circle.streak.currentStreak).toBe(0);

    await memberB.post(`/api/circles/${c1Id}/complete`).send({ assignmentId: day1AssignId });
    const afterTwo = await owner.get(`/api/circles/${c1Id}`);
    expect(afterTwo.body.circle.todayProgress.completedCount).toBe(2);
    expect(afterTwo.body.circle.streak.currentStreak).toBe(1);
    expect((await owner.get('/api/streak')).body.currentStreak).toBe(0);

    // 3. Test expired invitation rejection
    const shortInv = await owner.post(`/api/circles/${c1Id}/invitations`).send({ expiresInHours: 1 });
    const shortCode = shortInv.body.invitation.inviteCode;

    // Advance to Day 3 (2026-12-03 IST)
    clock.set('2026-12-03T04:00:00.000Z');
    const expiredJoin = await memberC.post('/api/circles/join').send({ inviteCode: shortCode });
    expect(expiredJoin.status).toBe(410);

    // 6. Owner starts Circle 2 on Day 3 -> independent journey (Kural 1), while Circle 1 is on Kural 3
    const c2Res = await owner.post('/api/circles').send({ name: 'Friends Evening Kural' });
    expect(c2Res.body.circle.currentDayNumber).toBe(1);

    // 5. Member C joins Circle 1 on Day 3 using valid code -> immediately receives Kural 3!
    const joinC = await memberC.post('/api/circles/join').send({ inviteCode: rawCode });
    expect(joinC.status).toBe(200);
    expect(joinC.body.circle.currentDayNumber).toBe(3);
    expect(joinC.body.circle.currentAssignment.kural.number).toBe(3);
    // Member C must NOT have Day 1 or Day 2 in their pending list (Option B + snapshot guarantee)
    expect(joinC.body.circle.myPending).toHaveLength(0);

    // 11. Historical Day 1 still has 2/2 eligible (NOT altered to 2/3 by Member C joining!)
    const hist = await owner.get(`/api/circles/${c1Id}/history`);
    const day1Hist = hist.body.items.find((i: any) => i.dayNumber === 1);
    expect(day1Hist.eligibleCount).toBe(2);
    expect(day1Hist.completedCount).toBe(2);
    expect(day1Hist.isPerfectDay).toBe(true);

    // 12. Shared pending readings: Owner & B have Day 2 pending; C has none
    const ownerPending = await owner.get(`/api/circles/${c1Id}/pending`);
    expect(ownerPending.body.myPending.map((p: any) => p.kuralNumber)).toEqual([2]);
    expect(ownerPending.body.aggregatePending).toEqual([
      expect.objectContaining({ kuralNumber: 2, pendingMemberCount: 2 })
    ]);

    // 9. On Day 3, only Owner + B complete (C pending) -> group streak remains 0
    const day3Id = joinC.body.circle.currentAssignment.id;
    await owner.post(`/api/circles/${c1Id}/complete`).send({ assignmentId: day3Id });
    await memberB.post(`/api/circles/${c1Id}/complete`).send({ assignmentId: day3Id });
    expect((await owner.get(`/api/circles/${c1Id}/streak`)).body.currentStreak).toBe(0);

    // Duplicate member completion rejected
    expect((await owner.post(`/api/circles/${c1Id}/complete`).send({ assignmentId: day3Id })).status).toBe(409);

    // Member C leaves -> past Day 1 & Day 2 snapshots untouched, Day 3 updates deterministically
    await memberC.post(`/api/circles/${c1Id}/leave`);
    const histAfterLeave = await owner.get(`/api/circles/${c1Id}/history`);
    const day1AfterLeave = histAfterLeave.body.items.find((i: any) => i.dayNumber === 1);
    const day2AfterLeave = histAfterLeave.body.items.find((i: any) => i.dayNumber === 2);
    expect(day1AfterLeave.eligibleCount).toBe(2);
    expect(day2AfterLeave.eligibleCount).toBe(2);

    // Revoking invitation prevents future joins
    const newInv = await owner.post(`/api/circles/${c1Id}/invitations`).send({});
    await owner.delete(`/api/circles/${c1Id}/invitations/${newInv.body.invitation.id}`);
    expect(
      (await outsider.post('/api/circles/join').send({ inviteCode: newInv.body.invitation.inviteCode })).status
    ).toBe(404);

    // Deleting a member's account preserves historical snapshot denominator for other members
    const delRes = await memberB.delete('/api/auth/account').send({ currentPassword: 'Password123!' });
    expect(delRes.status).toBe(200);
    const histAfterDelete = await owner.get(`/api/circles/${c1Id}/history`);
    expect(histAfterDelete.body.items.find((i: any) => i.dayNumber === 1).eligibleCount).toBe(2);
  });

  it('handles circle Day 1330 end state without restarting', async () => {
    const { app, clock } = setup();
    const owner = request.agent(app);
    await owner.post('/api/auth/register').send({ username: 'long_reader', password: 'Password123!' });
    const cRes = await owner.post('/api/circles').send({ name: 'Long Journey Circle' });
    const circleId = cRes.body.circle.id;

    clock.advanceDays(1335);
    expect((await owner.get(`/api/circles/${circleId}`)).status).toBe(401);
    await owner.post('/api/auth/login').send({ username: 'long_reader', password: 'Password123!' });
    const detail = await owner.get(`/api/circles/${circleId}`);
    expect(detail.status).toBe(200);
    expect(detail.body.circle.journeyEnded).toBe(true);
    expect(detail.body.circle.currentDayNumber).toBe(1330);
  });
});
