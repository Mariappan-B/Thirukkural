import type { PrismaClient } from '#prisma';
import { env } from '../config/env.js';
import { TOTAL_KURALS } from '../content/catalog.js';
import { NOTIFICATION_BODIES, NOTIFICATION_TITLES } from '../content/notificationCatalog.js';
import {
  dateStringToDbDate,
  getLocalDateString,
  getLocalTimeHHmm,
  isWithinQuietHours,
  isValidTimezone,
  parseHhMm
} from '../lib/date.js';
import type { NotificationService } from '../services/notificationService.js';
import type { createReadingService } from '../services/readingService.js';

export interface ReminderSchedulerOptions {
  prisma: PrismaClient;
  clock: () => Date;
  notifications: NotificationService;
  readingService: ReturnType<typeof createReadingService>;
  windowMinutes?: number;
  followupDelayMinutes?: number;
}

/**
 * Timezone-aware, idempotent daily reminder processor.
 *
 * Reminders are derived just-in-time from each reader's local clock and current day's
 * assignment, so a completed reading simply produces no reminder. Unique
 * (userId, dedupeKey) constraints guarantee at-most-once delivery even if the
 * scheduler overlaps or an external cron trigger runs alongside the interval.
 */
export function createReminderScheduler(options: ReminderSchedulerOptions) {
  const windowMinutes = options.windowMinutes ?? env.REMINDER_DISPATCH_WINDOW_MINUTES;
  const followupDelayMinutes = options.followupDelayMinutes ?? env.REMINDER_FOLLOWUP_DELAY_MINUTES;

  async function runDueReminders(nowArg?: Date) {
    const now = nowArg ?? options.clock();
    const users = await options.prisma.user.findMany({
      include: { notificationPreference: true }
    });

    let createdCount = 0;
    let remindersConsidered = 0;
    const errors: Array<{ userId: string; message: string }> = [];

    for (const user of users as Array<Record<string, any>>) {
      try {
        const pref =
          user.notificationPreference ??
          (await options.notifications.getPreferences(user.id));
        if (!pref.dailyReminderEnabled) continue;

        const timezone = isValidTimezone(pref.timezone)
          ? pref.timezone
          : user.timezone || env.DEFAULT_TIMEZONE;
        const localDate = getLocalDateString(now, timezone);
        const localTime = getLocalTimeHHmm(now, timezone);
        const minutes = parseHhMm(localTime);
        const reminderMinutes = parseHhMm(pref.reminderTime);
        if (minutes === null || reminderMinutes === null) continue;

        if (
          pref.quietHoursEnabled &&
          isWithinQuietHours(localTime, pref.quietHoursStart, pref.quietHoursEnd)
        ) {
          continue;
        }

        const sync = await options.readingService.syncUserAssignments(user.id);
        if (sync.elapsedDays > TOTAL_KURALS) continue;

        const todayAssignment = await options.prisma.dailyAssignment.findFirst({
          where: {
            userId: user.id,
            assignedDate: dateStringToDbDate(localDate)
          },
          include: { completion: true }
        });
        if (!todayAssignment || todayAssignment.completion) {
          // No assigned Kural today, or today's reading is already complete:
          // nothing to remind about. Unread reminders (if any) are cancelled.
          await options.notifications.cancelUnreadDailyReminders(user.id, localDate);
          continue;
        }

        const kuralNumber = todayAssignment.kuralId as number;
        const primaryDelta = minutes - reminderMinutes;
        if (primaryDelta >= 0 && primaryDelta < windowMinutes) {
          remindersConsidered += 1;
          let type: 'DAILY_REMINDER' | 'STREAK_AT_RISK' = 'DAILY_REMINDER';
          let titleKey: string = NOTIFICATION_TITLES.dailyReminder;
          let bodyKey: string = NOTIFICATION_BODIES.dailyReminder;
          const params: Record<string, string | number> = { kuralNumber, date: localDate };

          if (pref.streakAtRiskEnabled) {
            const streak = await options.readingService.getStreakSummary(user.id);
            if (streak.currentStreak >= 2) {
              type = 'STREAK_AT_RISK';
              titleKey = NOTIFICATION_TITLES.streakAtRisk;
              bodyKey = NOTIFICATION_BODIES.streakAtRisk;
              params.streak = streak.currentStreak;
            }
          }

          const created = await options.notifications.createNotification({
            userId: user.id,
            type,
            titleKey,
            bodyKey,
            params,
            linkPath: '/',
            localDate,
            dedupeKey: `reminder:${localDate}:primary`
          });
          if (created) createdCount += 1;
        }

        if (pref.secondReminderEnabled) {
          const followupMinutes = reminderMinutes + followupDelayMinutes;
          const followupDelta = minutes - followupMinutes;
          if (followupDelta >= 0 && followupDelta < windowMinutes) {
            remindersConsidered += 1;
            const created = await options.notifications.createNotification({
              userId: user.id,
              type: 'INCOMPLETE_REMINDER',
              titleKey: NOTIFICATION_TITLES.incompleteReminder,
              bodyKey: NOTIFICATION_BODIES.incompleteReminder,
              params: { kuralNumber, date: localDate },
              linkPath: '/',
              localDate,
              dedupeKey: `reminder:${localDate}:followup`
            });
            if (created) createdCount += 1;
          }
        }
      } catch (err) {
        errors.push({
          userId: String(user.id),
          message: err instanceof Error ? err.message : 'Unknown reminder error'
        });
      }
    }

    return {
      checkedUsers: users.length,
      remindersConsidered,
      createdCount,
      errors
    };
  }

  function start(intervalMs: number = env.REMINDER_SCHEDULER_INTERVAL_MS) {
    let running = false;
    const tick = async () => {
      if (running) return;
      running = true;
      try {
        await runDueReminders();
      } catch (err) {
        // Logged by caller's logger when wired; never crash the process for a reminder tick.
        console.error('Reminder scheduler tick failed', err);
      } finally {
        running = false;
      }
    };
    const timer = setInterval(() => void tick(), intervalMs);
    if (typeof timer.unref === 'function') timer.unref();
    void tick();
    return () => clearInterval(timer);
  }

  return { runDueReminders, start };
}
