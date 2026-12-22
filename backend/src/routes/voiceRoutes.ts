import { Router } from 'express';
import type { RequestWithAuth } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/validate.js';
import type { createVoiceService } from '../services/voiceService.js';

export function createVoiceRouter(
  voiceService: ReturnType<typeof createVoiceService>,
  requireAuth: ReturnType<typeof import('../middleware/auth.js').createAuthMiddleware>['requireAuth']
) {
  const router = Router();

  router.get(
    '/:id/voice/status',
    requireAuth,
    asyncHandler(async (req, res) => {
      const authReq = req as RequestWithAuth;
      const status = await voiceService.getStatusForCircle(req.params.id!, authReq.authUser!.id);
      res.status(200).json(status);
    })
  );

  router.post(
    '/:id/voice/token',
    requireAuth,
    asyncHandler(async (req, res) => {
      const authReq = req as RequestWithAuth;
      const token = await voiceService.issueToken(req.params.id!, authReq.authUser!.id);
      res.status(200).json(token);
    })
  );

  return router;
}
