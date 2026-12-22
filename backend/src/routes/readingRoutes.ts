import { Router, type Request } from 'express';
import { z } from 'zod';
import type { RequestWithAuth } from '../middleware/auth.js';
import { asyncHandler, validateBody, validateQuery } from '../middleware/validate.js';
import type { createReadingService } from '../services/readingService.js';

const completeReadingSchema = z
  .object({
    assignmentId: z.string().uuid().optional(),
    kuralNumber: z.number().int().min(1).max(1330).optional()
  })
  .refine((data) => Boolean(data.assignmentId || data.kuralNumber), {
    message: 'Either assignmentId or kuralNumber is required.'
  });

const historyQuerySchema = z.object({
  month: z
    .string()
    .regex(/^\d{4}-\d{2}$/, 'Month must be in YYYY-MM format.')
    .optional()
});

export function createReadingRouter(
  readingService: ReturnType<typeof createReadingService>,
  requireAuth: ReturnType<typeof import('../middleware/auth.js').createAuthMiddleware>['requireAuth']
) {
  const router = Router();

  router.post(
    '/readings/complete',
    requireAuth,
    validateBody(completeReadingSchema),
    asyncHandler(async (req, res) => {
      const authReq = req as RequestWithAuth;
      const result = await readingService.completeReading(authReq.authUser!.id, req.body);
      res.status(201).json(result);
    })
  );

  router.get(
    '/readings/history',
    requireAuth,
    validateQuery(historyQuerySchema),
    asyncHandler(async (req, res) => {
      const authReq = req as RequestWithAuth;
      const query = (req as Request & { validatedQuery: z.infer<typeof historyQuerySchema> }).validatedQuery;
      const history = await readingService.getReadingHistory(authReq.authUser!.id, query.month);
      res.status(200).json(history);
    })
  );

  router.get(
    '/readings/calendar',
    requireAuth,
    validateQuery(
      z.object({
        month: z
          .string()
          .regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Month must be in YYYY-MM format.')
          .optional()
      })
    ),
    asyncHandler(async (req, res) => {
      const authReq = req as RequestWithAuth;
      const query = (req as Request & { validatedQuery: { month?: string } }).validatedQuery;
      const calendar = await readingService.getReadingCalendar(authReq.authUser!.id, query.month);
      res.status(200).json(calendar);
    })
  );

  router.get(
    '/readings/pending',
    requireAuth,
    asyncHandler(async (req, res) => {
      const authReq = req as RequestWithAuth;
      const pending = await readingService.getPendingReadings(authReq.authUser!.id);
      res.status(200).json(pending);
    })
  );

  router.get(
    '/streak',
    requireAuth,
    asyncHandler(async (req, res) => {
      const authReq = req as RequestWithAuth;
      const streak = await readingService.getStreakSummary(authReq.authUser!.id);
      res.status(200).json(streak);
    })
  );

  return router;
}
