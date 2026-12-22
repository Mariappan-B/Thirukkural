import { Router } from 'express';
import { z } from 'zod';
import type { RequestWithAuth } from '../middleware/auth.js';
import { asyncHandler, validateQuery } from '../middleware/validate.js';
import { AppError } from '../lib/errors.js';
import type { createJourneyService } from '../services/journeyService.js';

const calendarQuerySchema = z.object({
  month: z
    .string()
    .regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Month must be in YYYY-MM format.')
    .optional()
});

export function createJourneyRouter(
  journeyService: ReturnType<typeof createJourneyService>,
  requireAuth: ReturnType<typeof import('../middleware/auth.js').createAuthMiddleware>['requireAuth']
) {
  const router = Router();

  router.get(
    '/journey',
    requireAuth,
    asyncHandler(async (req, res) => {
      const authReq = req as RequestWithAuth;
      const journey = await journeyService.getJourney(authReq.authUser!.id);
      res.status(200).json(journey);
    })
  );

  router.get(
    '/journey/chapters/:id',
    requireAuth,
    asyncHandler(async (req, res) => {
      const authReq = req as RequestWithAuth;
      const chapterNumber = Number(req.params.id);
      if (!Number.isInteger(chapterNumber)) {
        throw new AppError(400, 'INVALID_CHAPTER_NUMBER', 'Chapter number must be an integer between 1 and 133.');
      }
      const chapter = await journeyService.getChapterJourney(authReq.authUser!.id, chapterNumber);
      res.status(200).json(chapter);
    })
  );

  return router;
}

export { calendarQuerySchema };
