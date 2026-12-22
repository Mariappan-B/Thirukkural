import { AccessToken } from 'livekit-server-sdk';
import type { PrismaClient } from '#prisma';
import { env } from '../config/env.js';
import { AppError } from '../lib/errors.js';
import type { createCircleService } from './circleService.js';

export interface VoiceConfig {
  url: string;
  apiKey: string;
  apiSecret: string;
  tokenTtlSeconds: number;
  roomPrefix: string;
}

export interface VoiceServiceOptions {
  /** Explicit config for tests/deployments; when omitted env is read. Pass null to force unconfigured. */
  config?: VoiceConfig | null;
}

export function resolveVoiceConfig(): VoiceConfig | null {
  if (!env.LIVEKIT_URL || !env.LIVEKIT_API_KEY || !env.LIVEKIT_API_SECRET) {
    return null;
  }
  return {
    url: env.LIVEKIT_URL,
    apiKey: env.LIVEKIT_API_KEY,
    apiSecret: env.LIVEKIT_API_SECRET,
    tokenTtlSeconds: env.LIVEKIT_TOKEN_TTL_SECONDS,
    roomPrefix: env.LIVEKIT_ROOM_PREFIX
  };
}

function roomNameFor(config: VoiceConfig, circleId: string) {
  const safeCircle = circleId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
  return `${config.roomPrefix}-${safeCircle}`;
}

/**
 * Issues short-lived LiveKit join tokens only to authenticated active members of a
 * private circle. Credentials never leave the backend; the browser receives only a
 * scoped JWT. Audio is relayed live through the LiveKit SFU and is never recorded or
 * stored by this application.
 */
export function createVoiceService(
  _prisma: PrismaClient,
  clock: () => Date,
  circleService: ReturnType<typeof createCircleService>,
  options: VoiceServiceOptions = {}
) {
  const config = options.config !== undefined ? options.config : resolveVoiceConfig();

  function getStatus() {
    return {
      configured: Boolean(config),
      provider: 'livekit' as const,
      recordingEnabled: false
    };
  }

  async function getStatusForCircle(circleId: string, userId: string) {
    await circleService.requireActiveMembership(circleId, userId);
    return {
      ...getStatus(),
      circleId,
      roomName: config ? roomNameFor(config, circleId) : null
    };
  }

  async function issueToken(circleId: string, userId: string) {
    await circleService.requireActiveMembership(circleId, userId);
    if (!config) {
      throw new AppError(
        503,
        'VOICE_NOT_CONFIGURED',
        'Voice rooms are not configured on this server yet. Add LiveKit credentials to enable them.'
      );
    }

    const user = await _prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, username: true }
    });
    if (!user) {
      throw new AppError(404, 'USER_NOT_FOUND', 'User not found.');
    }

    const now = clock();
    const expiresAt = new Date(now.getTime() + config.tokenTtlSeconds * 1000);
    const roomName = roomNameFor(config, circleId);

    const token = new AccessToken(config.apiKey, config.apiSecret, {
      identity: `user-${user.id}`,
      name: user.username,
      ttl: config.tokenTtlSeconds
    });
    token.addGrant({
      room: roomName,
      roomJoin: true,
      canPublish: true,
      canSubscribe: true,
      canPublishData: true,
      canUpdateOwnMetadata: false,
      hidden: false,
      recorder: false
    });

    const jwt = await token.toJwt();
    return {
      configured: true,
      provider: 'livekit' as const,
      url: config.url,
      roomName,
      token: jwt,
      identity: `user-${user.id}`,
      displayName: user.username,
      expiresAt: expiresAt.toISOString(),
      ttlSeconds: config.tokenTtlSeconds,
      canPublish: true,
      canSubscribe: true,
      recordingEnabled: false as const
    };
  }

  return { getStatus, getStatusForCircle, issueToken };
}

export type VoiceService = ReturnType<typeof createVoiceService>;
