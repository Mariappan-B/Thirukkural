import type { NextFunction, Request, Response } from 'express';
import { env } from '../config/env.js';
import { AppError } from '../lib/errors.js';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * Defense-in-depth CSRF protection for cookie-authenticated state-changing endpoints.
 * Complements SameSite=Lax HTTP-only cookies by verifying Origin / Referer when present.
 */
export function csrfOriginCheck(req: Request, _res: Response, next: NextFunction): void {
  if (SAFE_METHODS.has(req.method)) {
    next();
    return;
  }

  const origin = req.headers.origin;
  const referer = req.headers.referer;

  // Non-browser clients (curl, server-to-server, tests without Origin header) are allowed
  // only when neither Origin nor Referer is present.
  if (!origin && !referer) {
    next();
    return;
  }

  const allowed = new Set(env.corsOriginsList);

  if (origin) {
    if (allowed.has(origin)) {
      next();
      return;
    }
    next(new AppError(403, 'CSRF_ORIGIN_REJECTED', 'Cross-origin request denied.'));
    return;
  }

  if (referer) {
    try {
      const refOrigin = new URL(referer).origin;
      if (allowed.has(refOrigin)) {
        next();
        return;
      }
    } catch {
      // Invalid referer URL falls through to rejection
    }
    next(new AppError(403, 'CSRF_ORIGIN_REJECTED', 'Cross-origin request denied.'));
    return;
  }

  next();
}
