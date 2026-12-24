import type { NextFunction, Request, Response } from 'express';
import type { PrismaClient } from '#prisma';
import { env } from '../config/env.js';
import { sha256Hex } from '../lib/crypto.js';
import { AppError } from '../lib/errors.js';
import { clearSessionCookie } from '../lib/cookies.js';
import type { SessionRevocationBus } from '../services/sessionRevocationBus.js';

export interface AuthenticatedUser {
  id: string;
  username: string;
  timezone: string;
  preferredLanguage: 'ta' | 'en' | 'tl';
  journeyStartDate: Date;
  createdAt: Date;
}

export interface RequestWithAuth extends Request {
  authUser?: AuthenticatedUser;
  sessionId?: string;
}

export function createAuthMiddleware(
  prisma: PrismaClient,
  clock: () => Date,
  sessionRevocationBus?: Pick<SessionRevocationBus, 'revoke'>
) {
  async function resolveSession(req: Request, res: Response): Promise<{ user: AuthenticatedUser; sessionId: string } | null> {
    const rawToken = req.cookies?.[env.SESSION_COOKIE_NAME];
    if (typeof rawToken !== 'string' || rawToken.length < 16) {
      return null;
    }

    const tokenHash = sha256Hex(rawToken);
    const session = await prisma.session.findUnique({
      where: { tokenHash },
      include: {
        user: {
          select: {
            id: true,
            username: true,
            timezone: true,
            preferredLanguage: true,
            journeyStartDate: true,
            createdAt: true
          }
        }
      }
    });

    if (!session) {
      clearSessionCookie(res);
      return null;
    }

    const now = clock();
    if (session.expiresAt.getTime() <= now.getTime()) {
      await prisma.session.delete({ where: { id: session.id } }).catch(() => undefined);
      try {
        // Revocation notification is best-effort and must never change the auth response.
        sessionRevocationBus?.revoke(session.id);
      } catch {
        // Ignore notifier failures after the expired session has been removed.
      }
      clearSessionCookie(res);
      return null;
    }

    // Touch lastSeenAt at most every 5 minutes to reduce write churn
    if (now.getTime() - session.lastSeenAt.getTime() > 5 * 60 * 1000) {
      await prisma.session
        .update({ where: { id: session.id }, data: { lastSeenAt: now } })
        .catch(() => undefined);
    }

    return { user: session.user, sessionId: session.id };
  }

  const requireAuth = (req: Request, res: Response, next: NextFunction): void => {
    resolveSession(req, res)
      .then((resolved) => {
        if (!resolved) {
          next(new AppError(401, 'UNAUTHORIZED', 'Please sign in to continue.'));
          return;
        }
        const authReq = req as RequestWithAuth;
        authReq.authUser = resolved.user;
        authReq.sessionId = resolved.sessionId;
        next();
      })
      .catch(next);
  };

  const optionalAuth = (req: Request, res: Response, next: NextFunction): void => {
    resolveSession(req, res)
      .then((resolved) => {
        if (resolved) {
          const authReq = req as RequestWithAuth;
          authReq.authUser = resolved.user;
          authReq.sessionId = resolved.sessionId;
        }
        next();
      })
      .catch(next);
  };

  return { requireAuth, optionalAuth };
}
