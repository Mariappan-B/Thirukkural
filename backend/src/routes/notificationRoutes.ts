import crypto from 'node:crypto';
import { Router, type Request } from 'express';
import { z } from 'zod';
import { env } from '../config/env.js';
import type { RequestWithAuth } from '../middleware/auth.js';
import { asyncHandler, validateBody, validateQuery } from '../middleware/validate.js';
import { AppError } from '../lib/errors.js';
import type { createNotificationService } from '../services/notificationService.js';
import type { createReminderScheduler } from '../services/reminderScheduler.js';

const listQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).optional(),
  offset: z.coerce.number().int().min(0).max(10_000).optional()
});

const preferencesSchema = z
  .object({
    dailyReminderEnabled: z.boolean().optional(),
    reminderTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use HH:mm format.').optional(),
    timezone: z.string().trim().min(1).max(64).optional(),
    secondReminderEnabled: z.boolean().optional(),
    streakAtRiskEnabled: z.boolean().optional(),
    completionNotificationsEnabled: z.boolean().optional(),
    milestoneNotificationsEnabled: z.boolean().optional(),
    invitationNotificationsEnabled: z.boolean().optional(),
    groupUpdatesEnabled: z.boolean().optional(),
    pushEnabled: z.boolean().optional(),
    quietHoursEnabled: z.boolean().optional(),
    quietHoursStart: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use HH:mm format.').optional(),
    quietHoursEnd: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use HH:mm format.').optional()
  })
  .strict();

const pushSubscribeSchema = z.object({
  endpoint: z.string().url().max(2048),
  keys: z.object({
    p256dh: z.string().min(16).max(512),
    auth: z.string().min(8).max(256)
  })
});

const pushUnsubscribeSchema = z.object({
  endpoint: z.string().url().max(2048)
});

export function createNotificationRouter(
  notificationService: ReturnType<typeof createNotificationService>,
  requireAuth: ReturnType<typeof import('../middleware/auth.js').createAuthMiddleware>['requireAuth']
) {
  const router = Router();

  router.get(
    '/notifications',
    requireAuth,
    validateQuery(listQuerySchema),
    asyncHandler(async (req, res) => {
      const authReq = req as RequestWithAuth;
      const query = (req as Request & { validatedQuery: z.infer<typeof listQuerySchema> }).validatedQuery;
      const result = await notificationService.listNotifications(authReq.authUser!.id, query);
      res.status(200).json(result);
    })
  );

  router.get(
    '/notifications/unread-count',
    requireAuth,
    asyncHandler(async (req, res) => {
      const authReq = req as RequestWithAuth;
      const result = await notificationService.getUnreadCount(authReq.authUser!.id);
      res.status(200).json(result);
    })
  );

  router.post(
    '/notifications/read-all',
    requireAuth,
    asyncHandler(async (req, res) => {
      const authReq = req as RequestWithAuth;
      const result = await notificationService.markAllRead(authReq.authUser!.id);
      res.status(200).json(result);
    })
  );

  router.post(
    '/notifications/:id/read',
    requireAuth,
    asyncHandler(async (req, res) => {
      const authReq = req as RequestWithAuth;
      const result = await notificationService.markRead(authReq.authUser!.id, req.params.id!);
      res.status(200).json(result);
    })
  );

  router.get(
    '/notifications/preferences',
    requireAuth,
    asyncHandler(async (req, res) => {
      const authReq = req as RequestWithAuth;
      const preferences = await notificationService.getPreferences(authReq.authUser!.id);
      res.status(200).json({ preferences });
    })
  );

  router.patch(
    '/notifications/preferences',
    requireAuth,
    validateBody(preferencesSchema),
    asyncHandler(async (req, res) => {
      const authReq = req as RequestWithAuth;
      const preferences = await notificationService.updatePreferences(
        authReq.authUser!.id,
        req.body
      );
      res.status(200).json({ preferences });
    })
  );

  router.get(
    '/notifications/push/config',
    requireAuth,
    asyncHandler(async (_req, res) => {
      res.status(200).json(notificationService.getPushPublicConfig());
    })
  );

  router.post(
    '/notifications/push/subscribe',
    requireAuth,
    validateBody(pushSubscribeSchema),
    asyncHandler(async (req, res) => {
      const authReq = req as RequestWithAuth;
      await notificationService.savePushSubscription(
        authReq.authUser!.id,
        req.body,
        typeof req.headers['user-agent'] === 'string' ? req.headers['user-agent'].slice(0, 300) : undefined
      );
      const preferences = await notificationService.getPreferences(authReq.authUser!.id);
      res.status(201).json({ ok: true, preferences });
    })
  );

  router.post(
    '/notifications/push/unsubscribe',
    requireAuth,
    validateBody(pushUnsubscribeSchema),
    asyncHandler(async (req, res) => {
      const authReq = req as RequestWithAuth;
      await notificationService.removePushSubscription(authReq.authUser!.id, req.body.endpoint);
      const preferences = await notificationService.getPreferences(authReq.authUser!.id);
      res.status(200).json({ ok: true, preferences });
    })
  );

  return router;
}

function timingSafeSecretMatch(provided: string, expected: string) {
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function createInternalRouter(
  scheduler: ReturnType<typeof createReminderScheduler>,
  secretOverride?: string
) {
  const router = Router();

  router.post(
    '/reminders/run',
    asyncHandler(async (req, res) => {
      const expected = secretOverride ?? env.REMINDER_CRON_SECRET;
      if (!expected) {
        throw new AppError(
          503,
          'REMINDER_CRON_NOT_CONFIGURED',
          'Set REMINDER_CRON_SECRET to enable the external reminder trigger.'
        );
      }
      const provided = req.headers['x-cron-secret'];
      if (typeof provided !== 'string' || !timingSafeSecretMatch(provided, expected)) {
        throw new AppError(401, 'INVALID_CRON_SECRET', 'Invalid scheduler secret.');
      }
      const result = await scheduler.runDueReminders();
      res.status(200).json(result);
    })
  );

  return router;
}
