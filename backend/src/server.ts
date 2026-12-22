import { env } from './config/env.js';
import { logger } from './config/logger.js';
import { prisma } from './config/prisma.js';
import { createApp } from './app.js';
import type { createReminderScheduler } from './services/reminderScheduler.js';

const app = createApp({ prisma });

const server = app.listen(env.PORT, () => {
  logger.info(
    { port: env.PORT, env: env.NODE_ENV, defaultTimezone: env.DEFAULT_TIMEZONE },
    'Thirukkural Digital Reading Companion API started'
  );
});

let stopScheduler: (() => void) | null = null;
if (env.REMINDER_SCHEDULER_ENABLED === 'true' && env.NODE_ENV !== 'test') {
  const scheduler = app.locals.reminderScheduler as ReturnType<typeof createReminderScheduler>;
  stopScheduler = scheduler.start(env.REMINDER_SCHEDULER_INTERVAL_MS);
  logger.info(
    { intervalMs: env.REMINDER_SCHEDULER_INTERVAL_MS },
    'In-process reminder scheduler started'
  );
}

async function shutdown(signal: string) {
  logger.info({ signal }, 'Shutting down server gracefully');
  stopScheduler?.();
  server.close(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });
}

process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));
