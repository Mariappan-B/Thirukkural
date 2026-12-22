import 'dotenv/config';
import { z } from 'zod';

const envSchema = z.object({
  DATABASE_URL: z.string().min(1).default('postgresql://thirukkural:thirukkural_local_dev_password@localhost:5432/thirukkural?schema=public'),
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  CORS_ORIGINS: z.string().default('http://localhost:3000'),
  SESSION_COOKIE_NAME: z.string().min(1).default('tk_session'),
  SESSION_TTL_DAYS: z.coerce.number().int().min(1).max(365).default(30),
  COOKIE_SECURE: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => (v === undefined ? undefined : v === 'true')),
  COOKIE_SAME_SITE: z.enum(['lax', 'strict', 'none']).default('lax'),
  COOKIE_DOMAIN: z.string().optional().default(''),
  DEFAULT_TIMEZONE: z.string().default('Asia/Kolkata'),
  AUTH_RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive().default(15 * 60 * 1000),
  AUTH_RATE_LIMIT_MAX: z.coerce.number().int().positive().default(30),
  INVITE_RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive().default(15 * 60 * 1000),
  INVITE_RATE_LIMIT_MAX: z.coerce.number().int().positive().default(20),
  DEFAULT_CIRCLE_MAX_MEMBERS: z.coerce.number().int().min(2).max(50).default(10),
  INVITE_DEFAULT_EXPIRY_HOURS: z.coerce.number().int().min(1).max(24 * 90).default(168),

  // LiveKit voice rooms (optional; voice endpoints return 503 when unset)
  LIVEKIT_URL: z.string().trim().optional().default(''),
  LIVEKIT_API_KEY: z.string().trim().optional().default(''),
  LIVEKIT_API_SECRET: z.string().trim().optional().default(''),
  LIVEKIT_TOKEN_TTL_SECONDS: z.coerce.number().int().min(60).max(6 * 60 * 60).default(900),
  LIVEKIT_ROOM_PREFIX: z.string().trim().min(1).max(40).default('circle-voice'),

  // Web Push (optional; in-app notifications still work when unset)
  WEB_PUSH_VAPID_PUBLIC_KEY: z.string().trim().optional().default(''),
  WEB_PUSH_VAPID_PRIVATE_KEY: z.string().trim().optional().default(''),
  WEB_PUSH_VAPID_SUBJECT: z.string().trim().optional().default('mailto:reminders@thirukkural.local'),

  // Reminder scheduler
  REMINDER_SCHEDULER_ENABLED: z
    .enum(['true', 'false'])
    .optional()
    .default('true'),
  REMINDER_SCHEDULER_INTERVAL_MS: z.coerce.number().int().min(15000).max(60 * 60 * 1000).default(60_000),
  REMINDER_DISPATCH_WINDOW_MINUTES: z.coerce.number().int().min(1).max(180).default(15),
  REMINDER_FOLLOWUP_DELAY_MINUTES: z.coerce.number().int().min(30).max(12 * 60).default(120),
  REMINDER_CRON_SECRET: z.string().trim().optional().default('')
});

export type AppEnv = Omit<z.infer<typeof envSchema>, 'COOKIE_SECURE'> & {
  COOKIE_SECURE: boolean;
  corsOriginsList: string[];
};

export function loadEnv(source: NodeJS.ProcessEnv = process.env): AppEnv {
  const parsed = envSchema.safeParse(source);
  if (!parsed.success) {
    const details = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
    throw new Error(`Invalid environment configuration: ${details}`);
  }
  const data = parsed.data;
  const cookieSecure = data.COOKIE_SECURE ?? data.NODE_ENV === 'production';
  const corsOriginsList = data.CORS_ORIGINS.split(',')
    .map((o) => o.trim())
    .filter(Boolean);

  return {
    ...data,
    COOKIE_SECURE: cookieSecure,
    corsOriginsList
  };
}

export const env = loadEnv();
