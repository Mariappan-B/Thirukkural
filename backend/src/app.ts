import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import * as pinoHttpModule from 'pino-http';
import type { PrismaClient } from '#prisma';
import { env } from './config/env.js';
import { logger } from './config/logger.js';
import { prisma as defaultPrisma } from './config/prisma.js';
import { createAuthMiddleware } from './middleware/auth.js';
import { csrfOriginCheck } from './middleware/csrf.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { AppError } from './lib/errors.js';
import { createAuthService } from './services/authService.js';
import { createKuralService } from './services/kuralService.js';
import { createReadingService } from './services/readingService.js';
import { createCircleService } from './services/circleService.js';
import { createCircleEventBus } from './services/circleEventBus.js';
import { createSessionRevocationBus } from './services/sessionRevocationBus.js';
import type { CircleSseOptions } from './routes/circleEvents.js';
import { createAuthRouter } from './routes/authRoutes.js';
import { createKuralRouter } from './routes/kuralRoutes.js';
import { createReadingRouter } from './routes/readingRoutes.js';
import { createCircleRouter } from './routes/circleRoutes.js';
import { createHealthRouter } from './routes/healthRoutes.js';
import { createJourneyRouter } from './routes/journeyRoutes.js';
import { createJourneyService } from './services/journeyService.js';
import {
  createNotificationService,
  type PushConfig,
  type PushSender
} from './services/notificationService.js';
import { createReminderScheduler } from './services/reminderScheduler.js';
import {
  createInternalRouter,
  createNotificationRouter
} from './routes/notificationRoutes.js';
import { createVoiceRouter } from './routes/voiceRoutes.js';
import { createVoiceService, type VoiceConfig } from './services/voiceService.js';

export interface AppDependencies {
  prisma?: PrismaClient;
  clock?: () => Date;
  pushConfig?: PushConfig | null;
  pushSender?: PushSender;
  voiceConfig?: VoiceConfig | null;
  reminderCronSecret?: string;
  reminderWindowMinutes?: number;
  reminderFollowupDelayMinutes?: number;
  circleSse?: CircleSseOptions;
}

export function createApp(deps: AppDependencies = {}) {
  const prisma = deps.prisma ?? defaultPrisma;
  const clock = deps.clock ?? (() => new Date());

  const app = express();
  app.set('trust proxy', 1);

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'same-site' }
    })
  );

  app.use(
    cors({
      origin(origin, callback) {
        if (!origin || env.corsOriginsList.includes(origin)) {
          callback(null, true);
        } else {
          callback(new AppError(403, 'CORS_ORIGIN_REJECTED', 'Cross-origin request denied.'));
        }
      },
      credentials: true
    })
  );

  app.use(cookieParser());
  app.use(express.json({ limit: '100kb' }));

  if (env.NODE_ENV !== 'test') {
    const createPinoHttp =
      (pinoHttpModule as unknown as { pinoHttp?: (opts: { logger: typeof logger }) => express.RequestHandler; default?: (opts: { logger: typeof logger }) => express.RequestHandler }).pinoHttp ??
      (pinoHttpModule as unknown as { default?: (opts: { logger: typeof logger }) => express.RequestHandler }).default;
    if (createPinoHttp) {
      app.use(createPinoHttp({ logger }));
    }
  }

  app.use(csrfOriginCheck);

  const sessionRevocationBus = createSessionRevocationBus();
  const authMiddleware = createAuthMiddleware(prisma, clock, sessionRevocationBus);
  const authService = createAuthService(prisma, clock, sessionRevocationBus);
  const kuralService = createKuralService(prisma);
  const notificationService = createNotificationService(prisma, clock, {
    pushConfig: deps.pushConfig,
    pushSender: deps.pushSender
  });
  const readingService = createReadingService(prisma, clock, notificationService);
  const circleEventBus = createCircleEventBus();
  const circleService = createCircleService(prisma, clock, notificationService, circleEventBus);
  const journeyService = createJourneyService(prisma, clock, readingService);
  const voiceService = createVoiceService(prisma, clock, circleService, {
    config: deps.voiceConfig
  });
  const reminderScheduler = createReminderScheduler({
    prisma,
    clock,
    notifications: notificationService,
    readingService,
    windowMinutes: deps.reminderWindowMinutes,
    followupDelayMinutes: deps.reminderFollowupDelayMinutes
  });

  app.locals.reminderScheduler = reminderScheduler;
  app.locals.circleEventBus = circleEventBus;
  app.locals.sessionRevocationBus = sessionRevocationBus;

  app.use('/api', createHealthRouter(prisma));
  app.use('/api/auth', createAuthRouter(authService, readingService, authMiddleware.requireAuth));
  app.use('/api', createKuralRouter(kuralService, readingService, authMiddleware.requireAuth));
  app.use('/api', createReadingRouter(readingService, authMiddleware.requireAuth));
  app.use('/api', createJourneyRouter(journeyService, authMiddleware.requireAuth));
  app.use(
    '/api/circles',
    createCircleRouter(
      circleService,
      authMiddleware.requireAuth,
      circleEventBus,
      sessionRevocationBus,
      deps.circleSse
    )
  );
  app.use('/api/circles', createVoiceRouter(voiceService, authMiddleware.requireAuth));
  app.use('/api', createNotificationRouter(notificationService, authMiddleware.requireAuth));
  app.use(
    '/api/internal',
    createInternalRouter(reminderScheduler, deps.reminderCronSecret)
  );

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
