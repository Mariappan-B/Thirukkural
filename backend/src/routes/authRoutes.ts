import { Router } from 'express';
import { z } from 'zod';
import { clearSessionCookie, setSessionCookie } from '../lib/cookies.js';
import { dbDateToDateString } from '../lib/date.js';
import type { RequestWithAuth } from '../middleware/auth.js';
import { authRateLimiter } from '../middleware/rateLimit.js';
import { asyncHandler, validateBody } from '../middleware/validate.js';
import type { createAuthService } from '../services/authService.js';
import type { createReadingService } from '../services/readingService.js';

const usernameSchema = z
  .string()
  .trim()
  .min(3, 'Username must be at least 3 characters.')
  .max(32, 'Username must be at most 32 characters.')
  .regex(/^[a-zA-Z0-9._-]+$/, 'Username may only contain letters, numbers, dots, underscores, or hyphens.');

const passwordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters.')
  .max(128, 'Password must be at most 128 characters.');

const registerSchema = z.object({
  username: usernameSchema,
  password: passwordSchema,
  timezone: z.string().min(1).max(64).optional(),
  preferredLanguage: z.enum(['ta', 'en', 'tl']).optional()
});

const loginSchema = z.object({
  username: z.string().trim().min(1, 'Username is required.').max(64),
  password: z.string().min(1, 'Password is required.').max(128)
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required.').max(128),
  newPassword: passwordSchema
});

const deleteAccountSchema = z.object({
  currentPassword: z.string().min(1, 'Password confirmation is required.').max(128)
});

export function createAuthRouter(
  authService: ReturnType<typeof createAuthService>,
  readingService: ReturnType<typeof createReadingService>,
  requireAuth: ReturnType<typeof import('../middleware/auth.js').createAuthMiddleware>['requireAuth']
) {
  const router = Router();

  router.post(
    '/register',
    authRateLimiter,
    validateBody(registerSchema),
    asyncHandler(async (req, res) => {
      const result = await authService.register(req.body);
      setSessionCookie(res, result.token, result.expiresAt);
      res.status(201).json({ user: result.user });
    })
  );

  router.post(
    '/login',
    authRateLimiter,
    validateBody(loginSchema),
    asyncHandler(async (req, res) => {
      const result = await authService.login(req.body);
      setSessionCookie(res, result.token, result.expiresAt);
      res.status(200).json({ user: result.user });
    })
  );

  router.post(
    '/logout',
    requireAuth,
    asyncHandler(async (req, res) => {
      const authReq = req as RequestWithAuth;
      await authService.logout(authReq.sessionId);
      clearSessionCookie(res);
      res.status(200).json({ ok: true });
    })
  );

  router.get(
    '/me',
    requireAuth,
    asyncHandler(async (req, res) => {
      const authReq = req as RequestWithAuth;
      const user = authReq.authUser!;
      const streak = await readingService.getStreakSummary(user.id);
      res.status(200).json({
        user: {
          id: user.id,
          username: user.username,
          timezone: user.timezone,
          preferredLanguage: user.preferredLanguage,
          journeyStartDate: dbDateToDateString(user.journeyStartDate),
          createdAt: user.createdAt.toISOString()
        },
        stats: {
          totalCompleted: streak.totalCompleted,
          currentStreak: streak.currentStreak,
          longestStreak: streak.longestStreak,
          progressPercent: streak.progressPercent,
          journeyDayNumber: streak.journeyDayNumber,
          journeyCompleted: streak.journeyCompleted,
          pendingCount: streak.pendingCount
        }
      });
    })
  );

  router.patch(
    '/language',
    requireAuth,
    validateBody(z.object({ preferredLanguage: z.enum(['ta', 'en', 'tl']) })),
    asyncHandler(async (req, res) => {
      const authReq = req as RequestWithAuth;
      await authService.setPreferredLanguage(authReq.authUser!.id, req.body.preferredLanguage);
      res.json({ preferredLanguage: req.body.preferredLanguage });
    })
  );

  router.patch(
    '/password',
    requireAuth,
    validateBody(changePasswordSchema),
    asyncHandler(async (req, res) => {
      const authReq = req as RequestWithAuth;
      await authService.changePassword({
        userId: authReq.authUser!.id,
        currentSessionId: authReq.sessionId!,
        currentPassword: req.body.currentPassword,
        newPassword: req.body.newPassword
      });
      res.status(200).json({ ok: true });
    })
  );

  router.delete(
    '/account',
    requireAuth,
    validateBody(deleteAccountSchema),
    asyncHandler(async (req, res) => {
      const authReq = req as RequestWithAuth;
      await authService.deleteAccount({
        userId: authReq.authUser!.id,
        currentPassword: req.body.currentPassword
      });
      clearSessionCookie(res);
      res.status(200).json({ ok: true });
    })
  );

  return router;
}
