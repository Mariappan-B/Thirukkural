import type { PrismaClient } from '#prisma';
import { env } from '../config/env.js';
import { generateOpaqueToken, hashPassword, sha256Hex, verifyPassword } from '../lib/crypto.js';
import { dateStringToDbDate, dbDateToDateString, getLocalDateString, isValidTimezone } from '../lib/date.js';
import { AppError, isPrismaUniqueError } from '../lib/errors.js';

export interface AuthSessionResult {
  token: string;
  expiresAt: Date;
  user: {
    id: string;
    username: string;
    timezone: string;
    preferredLanguage: 'ta' | 'en' | 'tl';
    journeyStartDate: string;
    createdAt: string;
  };
}

export function createAuthService(prisma: PrismaClient, clock: () => Date) {
  async function setPreferredLanguage(userId: string, preferredLanguage: 'ta' | 'en' | 'tl') {
    await prisma.user.update({where: {id: userId}, data: {preferredLanguage}});
  }
  async function createSessionForUser(userId: string, now: Date): Promise<{ token: string; expiresAt: Date }> {
    const token = generateOpaqueToken(32);
    const tokenHash = sha256Hex(token);
    const expiresAt = new Date(now.getTime() + env.SESSION_TTL_DAYS * 24 * 60 * 60 * 1000);

    await prisma.session.create({
      data: {
        tokenHash,
        userId,
        expiresAt,
        lastSeenAt: now
      }
    });

    return { token, expiresAt };
  }

  async function register(input: { username: string; password: string; timezone?: string; preferredLanguage?: 'ta' | 'en' | 'tl' }): Promise<AuthSessionResult> {
    const trimmedUsername = input.username.trim();
    const usernameNormalized = trimmedUsername.toLowerCase();
    const timezone = input.timezone && isValidTimezone(input.timezone) ? input.timezone : env.DEFAULT_TIMEZONE;
    const now = clock();
    const startDateStr = getLocalDateString(now, timezone);
    const startDateDb = dateStringToDbDate(startDateStr);

    const existing = await prisma.user.findUnique({ where: { usernameNormalized } });
    if (existing) {
      throw new AppError(409, 'USERNAME_TAKEN', 'This username is already taken. Please choose another.');
    }

    const passwordHash = await hashPassword(input.password);

    let user;
    try {
      user = await prisma.$transaction(async (tx) => {
        const created = await tx.user.create({
          data: {
            username: trimmedUsername,
            usernameNormalized,
            passwordHash,
            timezone,
            preferredLanguage: input.preferredLanguage ?? 'ta',
            journeyStartDate: startDateDb
          }
        });

        await tx.readingStreak.create({
          data: {
            userId: created.id,
            currentStreak: 0,
            longestStreak: 0,
            totalCompleted: 0
          }
        });

        await tx.dailyAssignment.create({
          data: {
            userId: created.id,
            kuralId: 1,
            dayNumber: 1,
            assignedDate: startDateDb,
            timezone
          }
        });

        return created;
      });
    } catch (err) {
      if (isPrismaUniqueError(err)) {
        throw new AppError(409, 'USERNAME_TAKEN', 'This username is already taken. Please choose another.');
      }
      throw err;
    }

    const session = await createSessionForUser(user.id, now);

    return {
      token: session.token,
      expiresAt: session.expiresAt,
      user: {
        id: user.id,
        username: user.username,
        timezone: user.timezone,
        preferredLanguage: user.preferredLanguage,
        journeyStartDate: dbDateToDateString(user.journeyStartDate),
        createdAt: user.createdAt.toISOString()
      }
    };
  }

  async function login(input: { username: string; password: string }): Promise<AuthSessionResult> {
    const usernameNormalized = input.username.trim().toLowerCase();
    const user = await prisma.user.findUnique({ where: { usernameNormalized } });

    if (!user) {
      throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid username or password.');
    }

    const valid = await verifyPassword(user.passwordHash, input.password);
    if (!valid) {
      throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid username or password.');
    }

    const now = clock();
    const session = await createSessionForUser(user.id, now);

    return {
      token: session.token,
      expiresAt: session.expiresAt,
      user: {
        id: user.id,
        username: user.username,
        timezone: user.timezone,
        preferredLanguage: user.preferredLanguage,
        journeyStartDate: dbDateToDateString(user.journeyStartDate),
        createdAt: user.createdAt.toISOString()
      }
    };
  }

  async function logout(sessionId: string | undefined): Promise<void> {
    if (!sessionId) return;
    await prisma.session.delete({ where: { id: sessionId } }).catch(() => undefined);
  }

  async function changePassword(input: {
    userId: string;
    currentSessionId: string;
    currentPassword: string;
    newPassword: string;
  }): Promise<void> {
    const user = await prisma.user.findUnique({ where: { id: input.userId } });
    if (!user) {
      throw new AppError(404, 'USER_NOT_FOUND', 'Account not found.');
    }

    const matches = await verifyPassword(user.passwordHash, input.currentPassword);
    if (!matches) {
      throw new AppError(401, 'INVALID_PASSWORD', 'Current password is incorrect.');
    }

    const newHash = await hashPassword(input.newPassword);

    await prisma.$transaction([
      prisma.user.update({
        where: { id: input.userId },
        data: { passwordHash: newHash }
      }),
      // Revoke all other sessions on password change
      prisma.session.deleteMany({
        where: {
          userId: input.userId,
          id: { not: input.currentSessionId }
        }
      })
    ]);
  }

  async function deleteAccount(input: { userId: string; currentPassword: string }): Promise<void> {
    const user = await prisma.user.findUnique({ where: { id: input.userId } });
    if (!user) {
      throw new AppError(404, 'USER_NOT_FOUND', 'Account not found.');
    }

    const matches = await verifyPassword(user.passwordHash, input.currentPassword);
    if (!matches) {
      throw new AppError(401, 'INVALID_PASSWORD', 'Password confirmation did not match.');
    }

    await prisma.user.delete({ where: { id: input.userId } });
  }

  return {
    setPreferredLanguage,
    register,
    login,
    logout,
    changePassword,
    deleteAccount
  };
}
