import { Router, type Request } from 'express';
import { z } from 'zod';
import { AppError } from '../lib/errors.js';
import type { RequestWithAuth } from '../middleware/auth.js';
import { asyncHandler, validateQuery } from '../middleware/validate.js';
import type { createKuralService } from '../services/kuralService.js';
import type { createReadingService } from '../services/readingService.js';
import {getLocalDateString} from '../lib/date.js';

const listKuralsQuerySchema = z.object({
  sectionId: z.coerce.number().int().min(1).max(3).optional(),
  chapterId: z.coerce.number().int().min(1).max(133).optional(),
  search: z.string().max(120).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20)
});

const chaptersQuerySchema = z.object({
  sectionId: z.coerce.number().int().min(1).max(3).optional()
});

export function createKuralRouter(
  kuralService: ReturnType<typeof createKuralService>,
  readingService: ReturnType<typeof createReadingService>,
  requireAuth: ReturnType<typeof import('../middleware/auth.js').createAuthMiddleware>['requireAuth']
) {
  const router = Router();

  // NOTE: /today and /validation must come BEFORE /:id
  router.get('/kurals/featured', asyncHandler(async (_req, res) => {
    const date = getLocalDateString(new Date(), 'Asia/Kolkata');
    const day = Math.floor(Date.parse(date + 'T00:00:00Z') / 86400000);
    const number = ((day % 1330) + 1330) % 1330 + 1;
    res.json({date, kural: await kuralService.getKuralByNumber(number)});
  }));
  router.get(
    '/kurals/today',
    requireAuth,
    asyncHandler(async (req, res) => {
      const authReq = req as RequestWithAuth;
      const today = await readingService.getTodayReading(authReq.authUser!.id);
      res.status(200).json(today);
    })
  );

  router.get(
    '/kurals/validation',
    requireAuth,
    asyncHandler(async (_req, res) => {
      const summary = await kuralService.getValidationSummary();
      res.status(200).json(summary);
    })
  );

  router.get(
    '/kurals',
    requireAuth,
    validateQuery(listKuralsQuerySchema),
    asyncHandler(async (req, res) => {
      const query = (req as Request & { validatedQuery: z.infer<typeof listKuralsQuerySchema> }).validatedQuery;
      const result = await kuralService.listKurals(query);
      res.status(200).json(result);
    })
  );

  router.get(
    '/kurals/:id',
    requireAuth,
    asyncHandler(async (req, res) => {
      const id = Number(req.params.id);
      if (!Number.isInteger(id)) {
        throw new AppError(400, 'INVALID_KURAL_NUMBER', 'Kural number must be an integer between 1 and 1330.');
      }
      const kural = await kuralService.getKuralByNumber(id);
      res.status(200).json({ kural });
    })
  );

  router.get(
    '/sections',
    requireAuth,
    asyncHandler(async (_req, res) => {
      const sections = await kuralService.getSections();
      res.status(200).json({ items: sections });
    })
  );

  router.get(
    '/chapters',
    requireAuth,
    validateQuery(chaptersQuerySchema),
    asyncHandler(async (req, res) => {
      const query = (req as Request & { validatedQuery: z.infer<typeof chaptersQuerySchema> }).validatedQuery;
      const chapters = await kuralService.getChapters(query.sectionId);
      res.status(200).json({ items: chapters });
    })
  );

  router.get(
    '/chapters/:id/kurals',
    requireAuth,
    asyncHandler(async (req, res) => {
      const id = Number(req.params.id);
      if (!Number.isInteger(id)) {
        throw new AppError(400, 'INVALID_CHAPTER_NUMBER', 'Chapter number must be an integer between 1 and 133.');
      }
      const result = await kuralService.getChapterKurals(id);
      res.status(200).json(result);
    })
  );

  return router;
}
