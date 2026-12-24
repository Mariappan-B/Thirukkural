import { Router } from 'express';
import { z } from 'zod';
import { AppError } from '../lib/errors.js';
import type { RequestWithAuth } from '../middleware/auth.js';
import { inviteRateLimiter } from '../middleware/rateLimit.js';
import { asyncHandler, validateBody } from '../middleware/validate.js';
import type { createCircleService } from '../services/circleService.js';
import type { CircleEventBus } from '../services/circleEventBus.js';
import type { SessionRevocationBus } from '../services/sessionRevocationBus.js';
import { createCircleEventsHandler, type CircleSseOptions } from './circleEvents.js';

const createCircleSchema = z.object({
  name: z.string().trim().min(2, 'Circle name must be at least 2 characters.').max(60),
  description: z.string().trim().max(240).optional(),
  timezone: z.string().min(1).max(64).optional()
});

const updateCircleSchema = z.object({
  name: z.string().trim().min(2).max(60).optional(),
  description: z.string().trim().max(240).nullable().optional()
});

const createInvitationSchema = z.object({
  expiresInHours: z.number().int().min(1).max(24 * 90).optional(),
  maxUses: z.number().int().min(1).max(10).optional(),
  inviteUsername: z
    .string()
    .trim()
    .min(3)
    .max(32)
    .regex(/^[a-zA-Z0-9._-]+$/, 'Username may only contain letters, numbers, dots, underscores, or hyphens.')
    .optional()
});

const joinCircleSchema = z.object({
  inviteCode: z.string().trim().min(6, 'Please enter a valid invitation code.').max(64)
});

const completeCircleSchema = z.object({
  assignmentId: z.string().uuid('Invalid assignment identifier.')
});

export function createCircleRouter(
  circleService: ReturnType<typeof createCircleService>,
  requireAuth: ReturnType<typeof import('../middleware/auth.js').createAuthMiddleware>['requireAuth'],
  circleEventBus: CircleEventBus,
  sessionRevocationBus: SessionRevocationBus,
  sseOptions?: CircleSseOptions
) {
  const router = Router();

  // NOTE: /join and /events must be declared before /:id
  router.get(
    '/events',
    requireAuth,
    createCircleEventsHandler(circleEventBus, sessionRevocationBus, sseOptions)
  );

  router.post(
    '/join',
    requireAuth,
    inviteRateLimiter,
    validateBody(joinCircleSchema),
    asyncHandler(async (req, res) => {
      const authReq = req as RequestWithAuth;
      const circle = await circleService.joinCircle(authReq.authUser!.id, req.body.inviteCode);
      res.status(200).json({ circle });
    })
  );

  router.post(
    '/',
    requireAuth,
    validateBody(createCircleSchema),
    asyncHandler(async (req, res) => {
      const authReq = req as RequestWithAuth;
      const circle = await circleService.createCircle(authReq.authUser!.id, req.body);
      res.status(201).json({ circle });
    })
  );

  router.get(
    '/',
    requireAuth,
    asyncHandler(async (req, res) => {
      const authReq = req as RequestWithAuth;
      const items = await circleService.listUserCircles(authReq.authUser!.id);
      res.status(200).json({ items });
    })
  );

  router.get(
    '/:id',
    requireAuth,
    asyncHandler(async (req, res) => {
      const authReq = req as RequestWithAuth;
      const circle = await circleService.getCircleDetail(req.params.id!, authReq.authUser!.id);
      res.status(200).json({ circle });
    })
  );

  router.patch(
    '/:id',
    requireAuth,
    validateBody(updateCircleSchema),
    asyncHandler(async (req, res) => {
      const authReq = req as RequestWithAuth;
      const circle = await circleService.updateCircle(req.params.id!, authReq.authUser!.id, req.body);
      res.status(200).json({ circle });
    })
  );

  router.delete(
    '/:id',
    requireAuth,
    asyncHandler(async (req, res) => {
      const authReq = req as RequestWithAuth;
      await circleService.deleteCircle(req.params.id!, authReq.authUser!.id);
      res.status(200).json({ ok: true });
    })
  );

  router.post(
    '/:id/invitations',
    requireAuth,
    validateBody(createInvitationSchema),
    asyncHandler(async (req, res) => {
      const authReq = req as RequestWithAuth;
      const invitation = await circleService.createInvitation(req.params.id!, authReq.authUser!.id, req.body);
      res.status(201).json({ invitation });
    })
  );

  router.get(
    '/:id/invitations',
    requireAuth,
    asyncHandler(async (req, res) => {
      const authReq = req as RequestWithAuth;
      const items = await circleService.listInvitations(req.params.id!, authReq.authUser!.id);
      res.status(200).json({ items });
    })
  );

  router.delete(
    '/:id/invitations/:inviteId',
    requireAuth,
    asyncHandler(async (req, res) => {
      const authReq = req as RequestWithAuth;
      await circleService.revokeInvitation(req.params.id!, authReq.authUser!.id, req.params.inviteId!);
      res.status(200).json({ ok: true });
    })
  );

  router.get(
    '/:id/members',
    requireAuth,
    asyncHandler(async (req, res) => {
      const authReq = req as RequestWithAuth;
      const items = await circleService.getCircleMembers(req.params.id!, authReq.authUser!.id);
      res.status(200).json({ items });
    })
  );

  router.delete(
    '/:id/members/:userId',
    requireAuth,
    asyncHandler(async (req, res) => {
      const authReq = req as RequestWithAuth;
      if (!req.params.userId) {
        throw new AppError(400, 'INVALID_USER', 'Member userId is required.');
      }
      await circleService.removeMember(req.params.id!, authReq.authUser!.id, req.params.userId);
      res.status(200).json({ ok: true });
    })
  );

  router.post(
    '/:id/leave',
    requireAuth,
    asyncHandler(async (req, res) => {
      const authReq = req as RequestWithAuth;
      await circleService.leaveCircle(req.params.id!, authReq.authUser!.id);
      res.status(200).json({ ok: true });
    })
  );

  router.post(
    '/:id/complete',
    requireAuth,
    validateBody(completeCircleSchema),
    asyncHandler(async (req, res) => {
      const authReq = req as RequestWithAuth;
      const result = await circleService.completeCircleReading(
        req.params.id!,
        authReq.authUser!.id,
        req.body.assignmentId
      );
      res.status(201).json(result);
    })
  );

  router.get(
    '/:id/progress',
    requireAuth,
    asyncHandler(async (req, res) => {
      const authReq = req as RequestWithAuth;
      const progress = await circleService.getCircleProgress(req.params.id!, authReq.authUser!.id);
      res.status(200).json(progress);
    })
  );

  router.get(
    '/:id/pending',
    requireAuth,
    asyncHandler(async (req, res) => {
      const authReq = req as RequestWithAuth;
      const pending = await circleService.getCirclePending(req.params.id!, authReq.authUser!.id);
      res.status(200).json(pending);
    })
  );

  router.get(
    '/:id/history',
    requireAuth,
    asyncHandler(async (req, res) => {
      const authReq = req as RequestWithAuth;
      const history = await circleService.getCircleHistory(req.params.id!, authReq.authUser!.id);
      res.status(200).json(history);
    })
  );

  router.get(
    '/:id/streak',
    requireAuth,
    asyncHandler(async (req, res) => {
      const authReq = req as RequestWithAuth;
      const streak = await circleService.getCircleStreak(req.params.id!, authReq.authUser!.id);
      res.status(200).json(streak);
    })
  );

  return router;
}
