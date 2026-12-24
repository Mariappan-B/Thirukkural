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
    advanceHours: (hours: number) => {
      current = new Date(current.getTime() + hours * 60 * 60 * 1000);
    }
  };
}

function setup() {
  const clock = makeClock('2026-12-01T04:00:00.000Z'); // 2026-12-01 09:30 IST
  const prisma = createInMemoryPrisma();
  const app = createApp({ prisma, clock: clock.now });
  return { app, prisma, clock };
}

async function registerUser(app: any, username: string) {
  const agent = request.agent(app);
  const res = await agent.post('/api/auth/register').send({
    username,
    password: 'Password123!',
    timezone: 'Asia/Kolkata'
  });
  expect(res.status).toBe(201);
  return { agent, user: res.body.user };
}

async function createCircleWithInvite(
  app: any,
  ownerAgent: any,
  name: string,
  inviteBody: Record<string, unknown> = {}
) {
  const circleRes = await ownerAgent.post('/api/circles').send({ name });
  expect(circleRes.status).toBe(201);
  const circleId = circleRes.body.circle.id;
  const inviteRes = await ownerAgent
    .post(`/api/circles/${circleId}/invitations`)
    .send(inviteBody);
  expect(inviteRes.status).toBe(201);
  return {
    circleId,
    invitation: inviteRes.body.invitation as {
      id: string;
      inviteCode: string;
      maxUses: number;
      useCount: number;
    }
  };
}

describe('Reading circles — multi-account roles, ownership, and membership audit', () => {
  it('keeps mari/test1 roles, membership lists, and owner-only controls correct for both accounts', async () => {
    const { app, prisma } = setup();
    const store = (prisma as any).__debugStore;

    const mari = await registerUser(app, 'mari');
    const test1 = await registerUser(app, 'test1');
    const outsider = await registerUser(app, 'outsider_circle');

    // Owner creates the circle; creator is persisted and displayed as OWNER.
    const createRes = await mari.agent.post('/api/circles').send({ name: 'Vaasippoma' });
    expect(createRes.status).toBe(201);
    const circleId = createRes.body.circle.id as string;
    expect(createRes.body.circle).toMatchObject({
      ownerId: mari.user.id,
      myRole: 'OWNER',
      activeMemberCount: 1
    });
    expect(createRes.body.circle.members).toEqual([
      expect.objectContaining({
        userId: mari.user.id,
        username: 'mari',
        role: 'OWNER',
        isCurrentUser: true
      })
    ]);

    const mariList = await mari.agent.get('/api/circles');
    expect(mariList.body.items).toHaveLength(1);
    expect(mariList.body.items[0]).toMatchObject({
      id: circleId,
      role: 'OWNER',
      memberCount: 1
    });

    // A second account has no access or membership before joining.
    expect((await test1.agent.get('/api/circles')).body.items).toEqual([]);
    expect((await outsider.agent.get('/api/circles')).body.items).toEqual([]);
    expect((await test1.agent.get(`/api/circles/${circleId}`)).status).toBe(403);
    expect((await test1.agent.get(`/api/circles/${circleId}/members`)).status).toBe(403);
    expect((await test1.agent.get(`/api/circles/${circleId}/history`)).status).toBe(403);

    const invRes = await mari.agent
      .post(`/api/circles/${circleId}/invitations`)
      .send({ expiresInHours: 168, maxUses: 10 });
    expect(invRes.status).toBe(201);
    const inviteId = invRes.body.invitation.id as string;
    const inviteCode = invRes.body.invitation.inviteCode as string;

    // Joining does not grant creator/owner role.
    const joinRes = await test1.agent.post('/api/circles/join').send({ inviteCode });
    expect(joinRes.status).toBe(200);
    expect(joinRes.body.circle).toMatchObject({
      id: circleId,
      ownerId: mari.user.id,
      myRole: 'MEMBER',
      activeMemberCount: 2
    });
    expect(joinRes.body.circle.members).toEqual([
      expect.objectContaining({
        userId: mari.user.id,
        username: 'mari',
        role: 'OWNER',
        isCurrentUser: false
      }),
      expect.objectContaining({
        userId: test1.user.id,
        username: 'test1',
        role: 'MEMBER',
        isCurrentUser: true
      })
    ]);

    // Both accounts see the same persisted membership and their own roles.
    const mariDetail = await mari.agent.get(`/api/circles/${circleId}`);
    expect(mariDetail.status).toBe(200);
    expect(mariDetail.body.circle.myRole).toBe('OWNER');
    expect(mariDetail.body.circle.activeMemberCount).toBe(2);
    expect(mariDetail.body.circle.members).toEqual([
      expect.objectContaining({ userId: mari.user.id, role: 'OWNER', isCurrentUser: true }),
      expect.objectContaining({ userId: test1.user.id, role: 'MEMBER', isCurrentUser: false })
    ]);

    const test1Detail = await test1.agent.get(`/api/circles/${circleId}`);
    expect(test1Detail.status).toBe(200);
    expect(test1Detail.body.circle.myRole).toBe('MEMBER');
    expect(test1Detail.body.circle.members.find((m: any) => m.userId === test1.user.id)).toMatchObject({
      role: 'MEMBER',
      isCurrentUser: true
    });

    const mariCirclesAfterJoin = await mari.agent.get('/api/circles');
    const test1CirclesAfterJoin = await test1.agent.get('/api/circles');
    expect(mariCirclesAfterJoin.body.items).toEqual([
      expect.objectContaining({ id: circleId, role: 'OWNER', memberCount: 2 })
    ]);
    expect(test1CirclesAfterJoin.body.items).toEqual([
      expect.objectContaining({ id: circleId, role: 'MEMBER', memberCount: 2 })
    ]);

    // Dedicated members endpoint returns the same list with account-relative markers.
    const mariMembers = await mari.agent.get(`/api/circles/${circleId}/members`);
    const test1Members = await test1.agent.get(`/api/circles/${circleId}/members`);
    expect(mariMembers.status).toBe(200);
    expect(test1Members.status).toBe(200);
    expect(mariMembers.body.items).toEqual([
      expect.objectContaining({ userId: mari.user.id, role: 'OWNER', isCurrentUser: true }),
      expect.objectContaining({ userId: test1.user.id, role: 'MEMBER', isCurrentUser: false })
    ]);
    expect(test1Members.body.items).toEqual([
      expect.objectContaining({ userId: mari.user.id, role: 'OWNER', isCurrentUser: false }),
      expect.objectContaining({ userId: test1.user.id, role: 'MEMBER', isCurrentUser: true })
    ]);

    // Member cannot view/manage invitations, update, remove the owner, or delete the circle.
    expect((await test1.agent.get(`/api/circles/${circleId}/invitations`)).status).toBe(403);
    expect(
      (await test1.agent.post(`/api/circles/${circleId}/invitations`).send({ maxUses: 1 })).status
    ).toBe(403);
    expect(
      (await test1.agent.delete(`/api/circles/${circleId}/invitations/${inviteId}`)).status
    ).toBe(403);
    expect((await test1.agent.patch(`/api/circles/${circleId}`).send({ name: 'Hijacked' })).status).toBe(403);
    expect((await test1.agent.delete(`/api/circles/${circleId}/members/${mari.user.id}`)).status).toBe(403);
    const memberDeleteCircle = await test1.agent
      .delete(`/api/circles/${circleId}`)
      .send({ ownerId: test1.user.id, myRole: 'OWNER' });
    expect(memberDeleteCircle.status).toBe(403);
    expect(memberDeleteCircle.body.error.code).toBe('OWNER_ONLY');

    // The circle still exists for the owner after the member's delete attempt.
    expect((await mari.agent.get(`/api/circles/${circleId}`)).status).toBe(200);
    expect((await mari.agent.get('/api/circles')).body.items).toHaveLength(1);

    // Owner cannot leave; member can leave and immediately loses access.
    expect((await mari.agent.post(`/api/circles/${circleId}/leave`)).status).toBe(400);
    const leaveRes = await test1.agent.post(`/api/circles/${circleId}/leave`);
    expect(leaveRes.status).toBe(200);
    expect((await test1.agent.get(`/api/circles/${circleId}`)).status).toBe(403);
    expect((await test1.agent.get('/api/circles')).body.items).toEqual([]);
    const mariAfterLeave = await mari.agent.get(`/api/circles/${circleId}`);
    expect(mariAfterLeave.status).toBe(200);
    expect(mariAfterLeave.body.circle.activeMemberCount).toBe(1);
    expect(mariAfterLeave.body.circle.members.map((m: any) => m.username)).toEqual(['mari']);

    // Rejoining restores membership as MEMBER, never OWNER.
    const rejoinRes = await test1.agent.post('/api/circles/join').send({ inviteCode });
    expect(rejoinRes.status).toBe(200);
    expect(rejoinRes.body.circle.myRole).toBe('MEMBER');
    expect(rejoinRes.body.circle.members.find((m: any) => m.username === 'test1').role).toBe('MEMBER');

    // Simulate legacy/corrupted role rows: authorization and display still derive
    // ownership from ReadingCircle.ownerId.
    const test1MemberRow = store.circleMembers.find(
      (m: any) => m.circleId === circleId && m.userId === test1.user.id
    );
    const mariMemberRow = store.circleMembers.find(
      (m: any) => m.circleId === circleId && m.userId === mari.user.id
    );
    test1MemberRow.role = 'OWNER';
    mariMemberRow.role = 'MEMBER';

    const mariCorruptDetail = await mari.agent.get(`/api/circles/${circleId}`);
    const test1CorruptDetail = await test1.agent.get(`/api/circles/${circleId}`);
    expect(mariCorruptDetail.body.circle.myRole).toBe('OWNER');
    expect(test1CorruptDetail.body.circle.myRole).toBe('MEMBER');
    expect(
      mariCorruptDetail.body.circle.members.find((m: any) => m.userId === mari.user.id).role
    ).toBe('OWNER');
    expect(
      test1CorruptDetail.body.circle.members.find((m: any) => m.userId === test1.user.id).role
    ).toBe('MEMBER');
    expect((await mari.agent.get('/api/circles')).body.items[0].role).toBe('OWNER');
    expect((await test1.agent.get('/api/circles')).body.items[0].role).toBe('MEMBER');

    expect(
      (await test1.agent.post(`/api/circles/${circleId}/invitations`).send({ maxUses: 1 })).status
    ).toBe(403);
    expect((await test1.agent.patch(`/api/circles/${circleId}`).send({ name: 'Hijacked' })).status).toBe(403);
    expect((await test1.agent.delete(`/api/circles/${circleId}`)).status).toBe(403);
    expect(
      (await test1.agent.delete(`/api/circles/${circleId}/members/${mari.user.id}`)).status
    ).toBe(403);
    expect(
      (await mari.agent.patch(`/api/circles/${circleId}`).send({ description: 'Updated by owner' })).status
    ).toBe(200);
    expect((await mari.agent.post(`/api/circles/${circleId}/invitations`).send({})).status).toBe(201);

    // Same shared Kural and independent Mark as Read for both accounts.
    const mariDaily = await mari.agent.get(`/api/circles/${circleId}`);
    const test1Daily = await test1.agent.get(`/api/circles/${circleId}`);
    expect(mariDaily.body.circle.currentAssignment.id).toBe(test1Daily.body.circle.currentAssignment.id);
    expect(mariDaily.body.circle.currentAssignment.kural.number).toBe(1);
    expect(test1Daily.body.circle.currentAssignment.kural.number).toBe(1);
    const assignmentId = mariDaily.body.circle.currentAssignment.id;

    const test1Complete = await test1.agent
      .post(`/api/circles/${circleId}/complete`)
      .send({ assignmentId });
    expect(test1Complete.status).toBe(201);
    const afterTest1ForTest1 = await test1.agent.get(`/api/circles/${circleId}`);
    expect(afterTest1ForTest1.body.circle.currentAssignment.myCompleted).toBe(true);
    const afterTest1 = await mari.agent.get(`/api/circles/${circleId}`);
    expect(afterTest1.body.circle.currentAssignment.myCompleted).toBe(false);
    expect(afterTest1.body.circle.todayProgress).toMatchObject({
      completedCount: 1,
      eligibleCount: 2
    });
    expect(afterTest1.body.circle.streak.currentStreak).toBe(0);

    const mariComplete = await mari.agent
      .post(`/api/circles/${circleId}/complete`)
      .send({ assignmentId });
    expect(mariComplete.status).toBe(201);
    const afterBoth = await mari.agent.get(`/api/circles/${circleId}`);
    expect(afterBoth.body.circle.currentAssignment.myCompleted).toBe(true);
    expect(afterBoth.body.circle.todayProgress.completedCount).toBe(2);
    expect(afterBoth.body.circle.streak.currentStreak).toBe(1);
    expect(
      (await mari.agent.post(`/api/circles/${circleId}/complete`).send({ assignmentId })).status
    ).toBe(409);

    // Only the actual owner can delete; deletion cascades circle-owned records.
    const deleteRes = await mari.agent.delete(`/api/circles/${circleId}`);
    expect(deleteRes.status).toBe(200);
    expect((await mari.agent.get('/api/circles')).body.items).toEqual([]);
    expect((await test1.agent.get('/api/circles')).body.items).toEqual([]);
    expect((await test1.agent.get(`/api/circles/${circleId}`)).status).toBe(403);
    expect(store.readingCircles.filter((c: any) => c.id === circleId)).toHaveLength(0);
    expect(store.circleMembers.filter((m: any) => m.circleId === circleId)).toHaveLength(0);
    expect(store.circleInvitations.filter((i: any) => i.circleId === circleId)).toHaveLength(0);
    expect(store.circleDailyAssignments.filter((a: any) => a.circleId === circleId)).toHaveLength(0);
    expect(
      store.circleDailyMemberSnapshots.filter((s: any) => s.circleId === circleId)
    ).toHaveLength(0);
    expect(store.circleDailyCompletions.filter((c: any) => c.circleId === circleId)).toHaveLength(0);
    expect(store.circleStreaks.filter((s: any) => s.circleId === circleId)).toHaveLength(0);
  });

  it('serializes concurrent invitation consumption, duplicate joins, and circle capacity', async () => {
    // Fake-based concurrency coverage: the in-memory helper serializes interactive
    // transactions and rolls back on error, but it does not exercise real PostgreSQL
    // row locks ($queryRaw is a stub). Real-DB integration coverage is still needed
    // to verify locking/isolation behavior directly.
    const { app, prisma } = setup();
    const store = (prisma as any).__debugStore;

    const owner = await registerUser(app, 'concurrent_owner');
    const joiners = await Promise.all(
      Array.from({ length: 5 }, (_, idx) => registerUser(app, `concurrent_joiner_${idx + 1}`))
    );

    const { circleId, invitation } = await createCircleWithInvite(app, owner.agent, 'Concurrent Circle', {
      maxUses: 2,
      expiresInHours: 24
    });

    const results = await Promise.all(
      joiners.map((joiner) =>
        joiner.agent.post('/api/circles/join').send({ inviteCode: invitation.inviteCode })
      )
    );
    const statuses = results.map((res) => res.status).sort();
    expect(statuses).toEqual([200, 200, 410, 410, 410]);
    for (const res of results.filter((r) => r.status === 410)) {
      expect(res.body.error.code).toBe('INVITATION_EXHAUSTED');
    }
    for (const res of results.filter((r) => r.status === 200)) {
      expect(res.body.circle.myRole).toBe('MEMBER');
    }

    const storedInvite = store.circleInvitations.find((i: any) => i.id === invitation.id);
    expect(storedInvite.useCount).toBe(2);
    const winnerIndexes = results
      .map((res, idx) => (res.status === 200 ? idx : -1))
      .filter((idx) => idx >= 0);
    expect(winnerIndexes).toHaveLength(2);

    const ownerDetail = await owner.agent.get(`/api/circles/${circleId}`);
    expect(ownerDetail.body.circle.activeMemberCount).toBe(3);
    expect(ownerDetail.body.circle.members).toHaveLength(3);
    expect(ownerDetail.body.circle.members[0]).toMatchObject({ role: 'OWNER', isCurrentUser: true });
    expect(ownerDetail.body.circle.members.slice(1).every((m: any) => m.role === 'MEMBER')).toBe(true);

    for (let idx = 0; idx < joiners.length; idx++) {
      const list = await joiners[idx].agent.get('/api/circles');
      if (winnerIndexes.includes(idx)) {
        expect(list.body.items).toEqual([
          expect.objectContaining({ id: circleId, role: 'MEMBER', memberCount: 3 })
        ]);
      } else {
        expect(list.body.items).toEqual([]);
      }
    }

    // Concurrent duplicate joins by one user consume only one invitation use.
    const duplicateJoin = await createCircleWithInvite(app, owner.agent, 'Duplicate Join Circle', {
      maxUses: 3
    });
    const duplicateUser = await registerUser(app, 'concurrent_duplicate');
    const duplicateResults = await Promise.all([
      duplicateUser.agent
        .post('/api/circles/join')
        .send({ inviteCode: duplicateJoin.invitation.inviteCode }),
      duplicateUser.agent
        .post('/api/circles/join')
        .send({ inviteCode: duplicateJoin.invitation.inviteCode })
    ]);
    expect(duplicateResults.map((r) => r.status).sort()).toEqual([200, 409]);
    const dupFailure = duplicateResults.find((r) => r.status === 409)!;
    expect(dupFailure.body.error.code).toBe('ALREADY_MEMBER');
    expect(
      store.circleInvitations.find((i: any) => i.id === duplicateJoin.invitation.id).useCount
    ).toBe(1);

    const dupSequential = await duplicateUser.agent
      .post('/api/circles/join')
      .send({ inviteCode: duplicateJoin.invitation.inviteCode });
    expect(dupSequential.status).toBe(409);
    expect(
      store.circleInvitations.find((i: any) => i.id === duplicateJoin.invitation.id).useCount
    ).toBe(1);
    const dupDetail = await owner.agent.get(`/api/circles/${duplicateJoin.circleId}`);
    expect(dupDetail.body.circle.activeMemberCount).toBe(2);
    expect(
      dupDetail.body.circle.members.filter((m: any) => m.userId === duplicateUser.user.id)
    ).toHaveLength(1);

    // Concurrent joins also respect maxMembers; rejected joins do not burn invite uses.
    const capacityCircleRes = await owner.agent.post('/api/circles').send({ name: 'Capacity Circle' });
    expect(capacityCircleRes.status).toBe(201);
    const capacityCircleId = capacityCircleRes.body.circle.id as string;
    store.readingCircles.find((c: any) => c.id === capacityCircleId).maxMembers = 3;
    const capacityInviteRes = await owner.agent
      .post(`/api/circles/${capacityCircleId}/invitations`)
      .send({ maxUses: 5 });
    expect(capacityInviteRes.status).toBe(201);
    const capacityCode = capacityInviteRes.body.invitation.inviteCode as string;
    const capacityInvitationId = capacityInviteRes.body.invitation.id as string;

    const winner = joiners[winnerIndexes[0]];
    const fillRes = await winner.agent.post('/api/circles/join').send({ inviteCode: capacityCode });
    expect(fillRes.status).toBe(200);
    expect(fillRes.body.circle.activeMemberCount).toBe(2);

    const loserIndexes = results
      .map((res, idx) => (res.status === 410 ? idx : -1))
      .filter((idx) => idx >= 0);
    const capacityAttempts = await Promise.all(
      loserIndexes.slice(0, 2).map((idx) =>
        joiners[idx].agent.post('/api/circles/join').send({ inviteCode: capacityCode })
      )
    );
    expect(capacityAttempts.map((r) => r.status).sort()).toEqual([200, 409]);
    const fullFailure = capacityAttempts.find((r) => r.status === 409)!;
    expect(fullFailure.body.error.code).toBe('CIRCLE_FULL');
    expect(
      store.circleInvitations.find((i: any) => i.id === capacityInvitationId).useCount
    ).toBe(2);
    const capacityDetail = await owner.agent.get(`/api/circles/${capacityCircleId}`);
    expect(capacityDetail.body.circle.activeMemberCount).toBe(3);
    expect(capacityDetail.body.circle.members).toHaveLength(3);
  });

  it('handles expiring, revoked, exhausted, invalid, removed, and rejoining invite flows safely', async () => {
    const { app, prisma, clock } = setup();
    const store = (prisma as any).__debugStore;
    const owner = await registerUser(app, 'edge_owner');
    const test1 = await registerUser(app, 'edge_test1');
    const test2 = await registerUser(app, 'edge_test2');
    const test3 = await registerUser(app, 'edge_test3');

    const { circleId, invitation } = await createCircleWithInvite(app, owner.agent, 'Edge Case Circle', {
      expiresInHours: 1,
      maxUses: 1
    });

    // Expired invitations are rejected without creating membership or consuming uses.
    clock.advanceHours(2);
    const expiredJoin = await test1.agent
      .post('/api/circles/join')
      .send({ inviteCode: invitation.inviteCode });
    expect(expiredJoin.status).toBe(410);
    expect(expiredJoin.body.error.code).toBe('INVITATION_EXPIRED');
    expect((await test1.agent.get(`/api/circles/${circleId}`)).status).toBe(403);

    // Revoked invitations are rejected.
    const inv2 = await owner.agent.post(`/api/circles/${circleId}/invitations`).send({ maxUses: 2 });
    expect(inv2.status).toBe(201);
    const revokeRes = await owner.agent.delete(
      `/api/circles/${circleId}/invitations/${inv2.body.invitation.id}`
    );
    expect(revokeRes.status).toBe(200);
    const revokedJoin = await test1.agent
      .post('/api/circles/join')
      .send({ inviteCode: inv2.body.invitation.inviteCode });
    expect(revokedJoin.status).toBe(404);
    expect(revokedJoin.body.error.code).toBe('INVALID_INVITATION');
    expect((await owner.agent.get(`/api/circles/${circleId}/invitations`)).body.items).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: inv2.body.invitation.id, revokedAt: expect.any(String) })
      ])
    );

    const invalidShort = await test1.agent.post('/api/circles/join').send({ inviteCode: 'ABC' });
    expect(invalidShort.status).toBe(400);
    const invalidUnknown = await test1.agent
      .post('/api/circles/join')
      .send({ inviteCode: 'AAAA-BBBB-CCCC-DDDD' });
    expect(invalidUnknown.status).toBe(404);

    // Single-use invitation: one join succeeds, a subsequent revoke/expiry is irrelevant to existing member.
    const singleUse = await owner.agent
      .post(`/api/circles/${circleId}/invitations`)
      .send({ maxUses: 1 });
    expect(singleUse.status).toBe(201);
    const singleCode = singleUse.body.invitation.inviteCode as string;
    expect((await test1.agent.post('/api/circles/join').send({ inviteCode: singleCode })).status).toBe(200);

    // Corrupt role, leave, and rejoin: display/authorization ignore the stale role
    // and leaving/rejoining normalizes the stored membership role back to MEMBER.
    const storedMember = store.circleMembers.find(
      (m: any) => m.circleId === circleId && m.userId === test1.user.id
    );
    expect(storedMember.role).toBe('MEMBER');
    storedMember.role = 'OWNER';
    const corruptedDetail = await test1.agent.get(`/api/circles/${circleId}`);
    expect(corruptedDetail.body.circle.myRole).toBe('MEMBER');
    expect(
      corruptedDetail.body.circle.members.find((m: any) => m.userId === test1.user.id).role
    ).toBe('MEMBER');

    // test1 cannot use the expired/exhausted single-use invite again, so create a fresh one.
    const freshInvite = await owner.agent
      .post(`/api/circles/${circleId}/invitations`)
      .send({ maxUses: 4 });
    expect(freshInvite.status).toBe(201);
    const freshCode = freshInvite.body.invitation.inviteCode as string;

    // Leave immediately removes access and normalizes the stored role.
    expect((await test1.agent.post(`/api/circles/${circleId}/leave`)).status).toBe(200);
    expect(storedMember).toMatchObject({ status: 'LEFT', role: 'MEMBER' });
    expect((await test1.agent.get(`/api/circles/${circleId}`)).status).toBe(403);
    expect(
      (await test1.agent.post(`/api/circles/${circleId}/leave`)).status
    ).toBe(403);

    // Even a stale OWNER role planted while inactive is reset on rejoin.
    storedMember.role = 'OWNER';
    const rejoinRes = await test1.agent.post('/api/circles/join').send({ inviteCode: freshCode });
    expect(rejoinRes.status).toBe(200);
    expect(rejoinRes.body.circle.myRole).toBe('MEMBER');
    expect(rejoinRes.body.circle.members.find((m: any) => m.userId === test1.user.id).role).toBe('MEMBER');
    expect(storedMember).toMatchObject({ status: 'ACTIVE', role: 'MEMBER' });

    // Owner removes test1. Non-owner removal is forbidden; removed member loses access and can rejoin.
    expect(
      (await test1.agent.delete(`/api/circles/${circleId}/members/${owner.user.id}`)).status
    ).toBe(403);
    expect(
      (await owner.agent.delete(`/api/circles/${circleId}/members/${owner.user.id}`)).status
    ).toBe(400);
    expect(
      (await owner.agent.delete(`/api/circles/${circleId}/members/00000000-0000-4000-8000-000000000000`)).status
    ).toBe(404);
    const removeRes = await owner.agent.delete(`/api/circles/${circleId}/members/${test1.user.id}`);
    expect(removeRes.status).toBe(200);
    expect((await test1.agent.get(`/api/circles/${circleId}`)).status).toBe(403);
    expect(
      (await owner.agent.delete(`/api/circles/${circleId}/members/${test1.user.id}`)).status
    ).toBe(404);

    const rejoinAfterRemove = await test1.agent
      .post('/api/circles/join')
      .send({ inviteCode: freshCode });
    expect(rejoinAfterRemove.status).toBe(200);
    expect(rejoinAfterRemove.body.circle.myRole).toBe('MEMBER');

    // Fresh invite useCount counts every successful join (including rejoins) and caps at maxUses.
    const freshInviteId = freshInvite.body.invitation.id as string;
    const ownerInvites = await owner.agent.get(`/api/circles/${circleId}/invitations`);
    const storedFresh = ownerInvites.body.items.find((i: any) => i.id === freshInviteId);
    expect(storedFresh).toMatchObject({ maxUses: 4, useCount: 2 });

    // test2 and test3 join with the fresh invite, exhausting its four total uses.
    expect((await test2.agent.post('/api/circles/join').send({ inviteCode: freshCode })).status).toBe(200);
    expect((await test3.agent.post('/api/circles/join').send({ inviteCode: freshCode })).status).toBe(200);
    const finalInvite = (await owner.agent.get(`/api/circles/${circleId}/invitations`)).body.items.find(
      (i: any) => i.id === freshInviteId
    );
    expect(finalInvite).toMatchObject({ maxUses: 4, useCount: 4 });

    // One more user is rejected with exhaustion; no membership is created.
    const test4 = await registerUser(app, 'edge_test4');
    const exhausted = await test4.agent
      .post('/api/circles/join')
      .send({ inviteCode: freshCode });
    expect(exhausted.status).toBe(410);
    expect(exhausted.body.error.code).toBe('INVITATION_EXHAUSTED');
    expect((await test4.agent.get(`/api/circles/${circleId}`)).status).toBe(403);

    const ownerDetail = await owner.agent.get(`/api/circles/${circleId}`);
    expect(ownerDetail.body.circle.activeMemberCount).toBe(4);
    expect(ownerDetail.body.circle.members.map((m: any) => m.username).sort()).toEqual([
      'edge_owner',
      'edge_test1',
      'edge_test2',
      'edge_test3'
    ]);
  });
});

describe('In-memory Prisma transaction helper', () => {
  it('rolls back all mutations made inside an interactive transaction that throws', async () => {
    const prisma = createInMemoryPrisma() as any;
    const store = prisma.__debugStore;
    const user = await prisma.user.create({
      data: {
        username: 'rollback_user',
        usernameNormalized: 'rollback_user',
        passwordHash: 'hash',
        timezone: 'Asia/Kolkata',
        preferredLanguage: 'ta',
        journeyStartDate: new Date('2026-12-01T00:00:00.000Z')
      }
    });
    const session = await prisma.session.create({
      data: {
        tokenHash: 'rollback-token-hash',
        userId: user.id,
        expiresAt: new Date('2027-01-01T00:00:00.000Z')
      }
    });
    const usersBefore = store.users.length;
    const sessionsBefore = store.sessions.length;

    await expect(
      prisma.$transaction(async (tx: any) => {
        await tx.user.update({
          where: { id: user.id },
          data: { username: 'changed_inside_tx' }
        });
        await tx.session.delete({ where: { id: session.id } });
        await tx.user.create({
          data: {
            username: 'partial_user',
            usernameNormalized: 'partial_user',
            passwordHash: 'hash',
            timezone: 'Asia/Kolkata',
            preferredLanguage: 'ta',
            journeyStartDate: new Date('2026-12-01T00:00:00.000Z')
          }
        });
        throw new Error('forced rollback');
      })
    ).rejects.toThrow('forced rollback');

    expect(store.users).toHaveLength(usersBefore);
    expect(store.sessions).toHaveLength(sessionsBefore);
    const reloadedUser = await prisma.user.findUnique({ where: { id: user.id } });
    expect(reloadedUser.username).toBe('rollback_user');
    expect(store.users.some((row: any) => row.usernameNormalized === 'partial_user')).toBe(false);
  });
});
