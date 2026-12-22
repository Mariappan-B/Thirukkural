import { TokenVerifier } from 'livekit-server-sdk';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { createInMemoryPrisma } from './helpers/inMemoryPrisma.js';

const voiceConfig = {
  url: 'wss://voice.example.test',
  apiKey: 'test-api-key',
  apiSecret: 'test-api-secret-at-least-32-characters-long',
  tokenTtlSeconds: 600,
  roomPrefix: 'circle-voice'
};

async function createCircleWithOwner(app: any, username = 'voice_owner') {
  const agent = request.agent(app);
  const reg = await agent
    .post('/api/auth/register')
    .send({ username, password: 'Password123!' });
  expect(reg.status).toBe(201);
  const circle = await agent.post('/api/circles').send({ name: 'Voice Circle' });
  expect(circle.status).toBe(201);
  return { agent, user: reg.body.user, circle: circle.body.circle };
}

async function addMember(app: any, ownerAgent: any, circleId: string, username = 'voice_member') {
  const agent = request.agent(app);
  const reg = await agent
    .post('/api/auth/register')
    .send({ username, password: 'Password123!' });
  expect(reg.status).toBe(201);
  const invitation = await ownerAgent
    .post(`/api/circles/${circleId}/invitations`)
    .send({ inviteUsername: username });
  expect(invitation.status).toBe(201);
  const joined = await agent.post('/api/circles/join').send({
    inviteCode: invitation.body.invitation.inviteCode
  });
  expect(joined.status).toBe(200);
  return { agent, user: reg.body.user };
}

describe('Private circle voice token boundary', () => {
  it('issues a short-lived scoped LiveKit token only to active members and never exposes the secret', async () => {
    const prisma = createInMemoryPrisma();
    const app = createApp({
      prisma,
      clock: () => new Date('2026-12-01T04:00:00.000Z'),
      voiceConfig
    });
    const { agent: ownerAgent, user: owner, circle } = await createCircleWithOwner(app);
    const outsiderAgent = request.agent(app);
    const outsiderReg = await outsiderAgent
      .post('/api/auth/register')
      .send({ username: 'voice_outsider', password: 'Password123!' });
    expect(outsiderReg.status).toBe(201);

    // Unauthenticated request is rejected.
    const anon = await request(app).post(`/api/circles/${circle.id}/voice/token`);
    expect(anon.status).toBe(401);

    // Non-member is rejected for both status and token.
    expect((await outsiderAgent.get(`/api/circles/${circle.id}/voice/status`)).status).toBe(403);
    expect((await outsiderAgent.post(`/api/circles/${circle.id}/voice/token`)).status).toBe(403);

    const ownerStatus = await ownerAgent.get(`/api/circles/${circle.id}/voice/status`);
    expect(ownerStatus.status).toBe(200);
    expect(ownerStatus.body).toMatchObject({
      configured: true,
      provider: 'livekit',
      recordingEnabled: false,
      roomName: `circle-voice-${circle.id}`
    });

    const ownerToken = await ownerAgent.post(`/api/circles/${circle.id}/voice/token`);
    expect(ownerToken.status).toBe(200);
    expect(ownerToken.body).toMatchObject({
      configured: true,
      provider: 'livekit',
      url: voiceConfig.url,
      roomName: `circle-voice-${circle.id}`,
      identity: `user-${owner.id}`,
      displayName: 'voice_owner',
      ttlSeconds: 600,
      recordingEnabled: false
    });
    expect(ownerToken.body.token).toBeTruthy();
    expect(JSON.stringify(ownerToken.body)).not.toContain(voiceConfig.apiSecret);
    expect(JSON.stringify(ownerToken.body)).not.toContain(voiceConfig.apiKey);

    const verifier = new TokenVerifier(voiceConfig.apiKey, voiceConfig.apiSecret);
    const claims = await verifier.verify(ownerToken.body.token);
    expect(claims.sub).toBe(`user-${owner.id}`);
    expect(claims.name).toBe('voice_owner');
    expect(claims.video).toMatchObject({
      room: `circle-voice-${circle.id}`,
      roomJoin: true,
      canPublish: true,
      canSubscribe: true,
      recorder: false
    });
    expect(new Date(ownerToken.body.expiresAt).getTime()).toBeGreaterThan(
      new Date('2026-12-01T04:00:00.000Z').getTime()
    );

    // Joining through a real invitation makes the reader an authorised member.
    const { agent: memberAgent, user: member } = await addMember(
      app,
      ownerAgent,
      circle.id,
      'voice_member'
    );
    const memberToken = await memberAgent.post(`/api/circles/${circle.id}/voice/token`);
    expect(memberToken.status).toBe(200);
    const memberClaims = await verifier.verify(memberToken.body.token);
    expect(memberClaims.sub).toBe(`user-${member.id}`);

    // After leaving, access is revoked immediately.
    const leave = await memberAgent.post(`/api/circles/${circle.id}/leave`);
    expect(leave.status).toBe(200);
    expect((await memberAgent.post(`/api/circles/${circle.id}/voice/token`)).status).toBe(403);
  });

  it('returns 503 VOICE_NOT_CONFIGURED instead of faking success when credentials are absent', async () => {
    const prisma = createInMemoryPrisma();
    const app = createApp({
      prisma,
      clock: () => new Date('2026-12-01T04:00:00.000Z'),
      voiceConfig: null
    });
    const { agent, circle } = await createCircleWithOwner(app, 'unconfigured_owner');
    const status = await agent.get(`/api/circles/${circle.id}/voice/status`);
    expect(status.status).toBe(200);
    expect(status.body).toMatchObject({ configured: false, recordingEnabled: false });

    const token = await agent.post(`/api/circles/${circle.id}/voice/token`);
    expect(token.status).toBe(503);
    expect(token.body.error.code).toBe('VOICE_NOT_CONFIGURED');
  });
});

describe('Circle invitation and group progress notifications', () => {
  it('notifies an invited reader and all members when the circle completes a perfect day', async () => {
    const prisma = createInMemoryPrisma();
    const app = createApp({
      prisma,
      clock: () => new Date('2026-12-01T04:00:00.000Z'),
      pushConfig: null,
      voiceConfig: null
    });
    const { agent: ownerAgent, circle } = await createCircleWithOwner(app, 'circle_owner');
    const memberAgent = request.agent(app);
    await memberAgent
      .post('/api/auth/register')
      .send({ username: 'circle_member', password: 'Password123!' });

    const invitation = await ownerAgent
      .post(`/api/circles/${circle.id}/invitations`)
      .send({ inviteUsername: 'circle_member' });
    expect(invitation.status).toBe(201);

    const inviteList = await memberAgent.get('/api/notifications');
    expect(inviteList.body.items).toHaveLength(1);
    expect(inviteList.body.items[0]).toMatchObject({
      type: 'CIRCLE_INVITATION',
      titleKey: 'New private circle invitation',
      linkPath: '/together'
    });
    expect(inviteList.body.items[0].params).toMatchObject({ circleName: 'Voice Circle' });
    // Invitation secret is never included in notification data.
    expect(JSON.stringify(inviteList.body)).not.toContain(invitation.body.invitation.inviteCode);

    await memberAgent.post('/api/circles/join').send({
      inviteCode: invitation.body.invitation.inviteCode
    });

    const ownerDetail = await ownerAgent.get(`/api/circles/${circle.id}`);
    const memberDetail = await memberAgent.get(`/api/circles/${circle.id}`);
    const ownerAssignmentId = ownerDetail.body.circle.currentAssignment.id;
    const memberAssignmentId = memberDetail.body.circle.currentAssignment.id;

    // Owner completes first — not a group-perfect event yet.
    await ownerAgent
      .post(`/api/circles/${circle.id}/complete`)
      .send({ assignmentId: ownerAssignmentId });
    const ownerNotificationsMid = await ownerAgent.get('/api/notifications');
    expect(
      ownerNotificationsMid.body.items.some((n: any) => n.type === 'GROUP_PROGRESS_UPDATE')
    ).toBe(false);

    // Member completes — now every snapshot member completed on time.
    await memberAgent
      .post(`/api/circles/${circle.id}/complete`)
      .send({ assignmentId: memberAssignmentId });

    const ownerNotifications = await ownerAgent.get('/api/notifications');
    const memberNotifications = await memberAgent.get('/api/notifications');
    for (const list of [ownerNotifications, memberNotifications]) {
      const groupUpdate = list.body.items.find((n: any) => n.type === 'GROUP_PROGRESS_UPDATE');
      expect(groupUpdate).toBeTruthy();
      expect(groupUpdate.titleKey).toBe('Circle reading update');
      expect(groupUpdate.linkPath).toBe(`/together/${circle.id}`);
      expect(groupUpdate.params).toMatchObject({ circleName: 'Voice Circle' });
    }
  });
});
