import * as webpush from 'web-push';
import type { PrismaClient } from '#prisma';
import { env } from '../config/env.js';
import {
  NOTIFICATION_BODIES,
  NOTIFICATION_TITLES,
  renderNotificationCopy,
  type NotificationLanguage
} from '../content/notificationCatalog.js';
import { TOTAL_KURALS, getChapterForKural, getSectionById } from '../content/catalog.js';
import { AppError, isPrismaUniqueError } from '../lib/errors.js';
import { dateStringToDbDate, dbDateToDateString, isValidTimezone, parseHhMm } from '../lib/date.js';

export type NotificationTypeName =
  | 'DAILY_REMINDER'
  | 'INCOMPLETE_REMINDER'
  | 'STREAK_AT_RISK'
  | 'READING_COMPLETED'
  | 'MILESTONE_ACHIEVED'
  | 'CIRCLE_INVITATION'
  | 'GROUP_PROGRESS_UPDATE';

export const REMINDER_NOTIFICATION_TYPES: NotificationTypeName[] = [
  'DAILY_REMINDER',
  'INCOMPLETE_REMINDER',
  'STREAK_AT_RISK'
];

export interface PushConfig {
  publicKey: string;
  privateKey: string;
  subject: string;
}

export interface PushSubscriptionPayload {
  endpoint: string;
  keys: { p256dh: string; auth: string };
}

export type PushSender = (
  subscription: PushSubscriptionPayload,
  payload: string
) => Promise<void>;

export interface NotificationServiceOptions {
  pushConfig?: PushConfig | null;
  pushSender?: PushSender;
}

export interface NotificationParams {
  [key: string]: string | number;
}

const STREAK_MILESTONES = [7, 30, 60, 100, 365];
const JOURNEY_PROGRESS_MILESTONES = [25, 50, 75, 100];

function resolvePushConfig(options: NotificationServiceOptions): PushConfig | null {
  if (options.pushConfig !== undefined) {
    const cfg = options.pushConfig;
    if (!cfg || !cfg.publicKey || !cfg.privateKey) return null;
    return cfg;
  }
  if (!env.WEB_PUSH_VAPID_PUBLIC_KEY || !env.WEB_PUSH_VAPID_PRIVATE_KEY) return null;
  return {
    publicKey: env.WEB_PUSH_VAPID_PUBLIC_KEY,
    privateKey: env.WEB_PUSH_VAPID_PRIVATE_KEY,
    subject: env.WEB_PUSH_VAPID_SUBJECT
  };
}

export function createNotificationService(
  prisma: PrismaClient,
  clock: () => Date,
  options: NotificationServiceOptions = {}
) {
  const pushConfig = resolvePushConfig(options);
  // Public configuration is only advertised when real VAPID keys are present.
  // Tests may inject a custom sender without claiming push is configured.
  const pushConfigured = Boolean(pushConfig);
  let vapidInitialised = false;

  function ensureVapid() {
    if (!pushConfig || vapidInitialised) return;
    webpush.setVapidDetails(pushConfig.subject, pushConfig.publicKey, pushConfig.privateKey);
    vapidInitialised = true;
  }

  const defaultPushSender: PushSender = async (subscription, payload) => {
    ensureVapid();
    await webpush.sendNotification(subscription, payload, { TTL: 60 * 60 });
  };

  function getPushPublicConfig() {
    return {
      enabled: Boolean(pushConfig),
      publicKey: pushConfig?.publicKey ?? null
    };
  }

  function serializePreferences(pref: Record<string, any>, subscriptionCount = 0) {
    return {
      dailyReminderEnabled: pref.dailyReminderEnabled,
      reminderTime: pref.reminderTime,
      timezone: pref.timezone,
      secondReminderEnabled: pref.secondReminderEnabled,
      streakAtRiskEnabled: pref.streakAtRiskEnabled,
      completionNotificationsEnabled: pref.completionNotificationsEnabled,
      milestoneNotificationsEnabled: pref.milestoneNotificationsEnabled,
      invitationNotificationsEnabled: pref.invitationNotificationsEnabled,
      groupUpdatesEnabled: pref.groupUpdatesEnabled,
      pushEnabled: pref.pushEnabled,
      quietHoursEnabled: pref.quietHoursEnabled,
      quietHoursStart: pref.quietHoursStart,
      quietHoursEnd: pref.quietHoursEnd,
      pushConfigured,
      pushSubscriptionCount: subscriptionCount
    };
  }

  async function getOrCreatePreferences(userId: string) {
    const existing = await prisma.userNotificationPreference.findUnique({ where: { userId } });
    if (existing) return existing;

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, timezone: true }
    });
    if (!user) {
      throw new AppError(404, 'USER_NOT_FOUND', 'User not found.');
    }

    try {
      return await prisma.userNotificationPreference.create({
        data: { userId, timezone: user.timezone || env.DEFAULT_TIMEZONE }
      });
    } catch (err) {
      if (isPrismaUniqueError(err)) {
        const again = await prisma.userNotificationPreference.findUnique({ where: { userId } });
        if (again) return again;
      }
      throw err;
    }
  }

  async function getPreferences(userId: string) {
    const pref = await getOrCreatePreferences(userId);
    const subscriptionCount = await prisma.pushSubscription.count({ where: { userId } });
    return serializePreferences(pref as Record<string, any>, subscriptionCount);
  }

  interface PreferenceInput {
    dailyReminderEnabled?: boolean;
    reminderTime?: string;
    timezone?: string;
    secondReminderEnabled?: boolean;
    streakAtRiskEnabled?: boolean;
    completionNotificationsEnabled?: boolean;
    milestoneNotificationsEnabled?: boolean;
    invitationNotificationsEnabled?: boolean;
    groupUpdatesEnabled?: boolean;
    pushEnabled?: boolean;
    quietHoursEnabled?: boolean;
    quietHoursStart?: string;
    quietHoursEnd?: string;
  }

  async function updatePreferences(userId: string, input: PreferenceInput) {
    const current = await getOrCreatePreferences(userId);
    if (input.timezone !== undefined && !isValidTimezone(input.timezone)) {
      throw new AppError(400, 'INVALID_TIMEZONE', 'Please choose a valid timezone.');
    }
    if (input.reminderTime !== undefined && parseHhMm(input.reminderTime) === null) {
      throw new AppError(400, 'INVALID_REMINDER_TIME', 'Reminder time must be in HH:mm format.');
    }
    if (input.quietHoursStart !== undefined && parseHhMm(input.quietHoursStart) === null) {
      throw new AppError(400, 'INVALID_QUIET_HOURS', 'Quiet hours start must be in HH:mm format.');
    }
    if (input.quietHoursEnd !== undefined && parseHhMm(input.quietHoursEnd) === null) {
      throw new AppError(400, 'INVALID_QUIET_HOURS', 'Quiet hours end must be in HH:mm format.');
    }

    const data: Record<string, any> = {};
    for (const key of [
      'dailyReminderEnabled',
      'reminderTime',
      'timezone',
      'secondReminderEnabled',
      'streakAtRiskEnabled',
      'completionNotificationsEnabled',
      'milestoneNotificationsEnabled',
      'invitationNotificationsEnabled',
      'groupUpdatesEnabled',
      'pushEnabled',
      'quietHoursEnabled',
      'quietHoursStart',
      'quietHoursEnd'
    ] as const) {
      if (input[key] !== undefined) data[key] = input[key];
    }

    const updated = await prisma.userNotificationPreference.update({
      where: { userId: current.userId },
      data
    });
    const subscriptionCount = await prisma.pushSubscription.count({ where: { userId } });
    return serializePreferences(updated as Record<string, any>, subscriptionCount);
  }

  function isTypeEnabled(pref: Record<string, any>, type: NotificationTypeName): boolean {
    switch (type) {
      case 'DAILY_REMINDER':
        return Boolean(pref.dailyReminderEnabled);
      case 'INCOMPLETE_REMINDER':
        return Boolean(pref.dailyReminderEnabled) && Boolean(pref.secondReminderEnabled);
      case 'STREAK_AT_RISK':
        return Boolean(pref.dailyReminderEnabled) && Boolean(pref.streakAtRiskEnabled);
      case 'READING_COMPLETED':
        return Boolean(pref.completionNotificationsEnabled);
      case 'MILESTONE_ACHIEVED':
        return Boolean(pref.milestoneNotificationsEnabled);
      case 'CIRCLE_INVITATION':
        return Boolean(pref.invitationNotificationsEnabled);
      case 'GROUP_PROGRESS_UPDATE':
        return Boolean(pref.groupUpdatesEnabled);
      default:
        return true;
    }
  }

  function serializeNotification(row: Record<string, any>) {
    return {
      id: row.id,
      type: row.type as NotificationTypeName,
      titleKey: row.titleKey as string,
      bodyKey: row.bodyKey as string,
      params: (row.params ?? null) as NotificationParams | null,
      linkPath: (row.linkPath ?? null) as string | null,
      localDate: (row.localDate ?? null) as string | null,
      readAt: row.readAt ? new Date(row.readAt).toISOString() : null,
      isRead: Boolean(row.readAt),
      createdAt: new Date(row.createdAt).toISOString()
    };
  }

  interface CreateNotificationInput {
    userId: string;
    type: NotificationTypeName;
    titleKey: string;
    bodyKey: string;
    params?: NotificationParams | null;
    linkPath?: string | null;
    localDate?: string | null;
    dedupeKey: string;
  }

  async function deliverPush(userId: string, notification: Record<string, any>) {
    const sender = options.pushSender ?? (pushConfig ? defaultPushSender : null);
    if (!sender) return;

    const [pref, user, subscriptions] = await Promise.all([
      getOrCreatePreferences(userId),
      prisma.user.findUnique({
        where: { id: userId },
        select: { preferredLanguage: true }
      }),
      prisma.pushSubscription.findMany({ where: { userId } })
    ]);

    if (!pref.pushEnabled || subscriptions.length === 0) return;

    const language = ((user?.preferredLanguage as NotificationLanguage) ?? 'ta') as NotificationLanguage;
    const copy = renderNotificationCopy(
      language,
      notification.titleKey,
      notification.bodyKey,
      (notification.params ?? null) as NotificationParams | null
    );
    const payload = JSON.stringify({
      title: copy.title,
      body: copy.body,
      url: notification.linkPath ?? '/',
      tag: notification.id,
      type: notification.type
    });

    for (const sub of subscriptions) {
      const subscription: PushSubscriptionPayload = {
        endpoint: sub.endpoint,
        keys: { p256dh: sub.p256dh, auth: sub.auth }
      };
      try {
        await sender(subscription, payload);
        await prisma.pushSubscription
          .update({
            where: { id: sub.id },
            data: { lastUsedAt: clock(), failureCount: 0 }
          })
          .catch(() => undefined);
      } catch (err) {
        const statusCode =
          (err as { statusCode?: number; status?: number } | null)?.statusCode ??
          (err as { status?: number } | null)?.status;
        if (statusCode === 404 || statusCode === 410) {
          // Subscription is permanently gone; remove it so we stop retrying.
          await prisma.pushSubscription.delete({ where: { id: sub.id } }).catch(() => undefined);
        } else {
          const nextFailures = (sub.failureCount ?? 0) + 1;
          if (nextFailures >= 5) {
            await prisma.pushSubscription.delete({ where: { id: sub.id } }).catch(() => undefined);
          } else {
            await prisma.pushSubscription
              .update({ where: { id: sub.id }, data: { failureCount: nextFailures } })
              .catch(() => undefined);
          }
        }
      }
    }
  }

  async function createNotification(input: CreateNotificationInput) {
    const pref = await getOrCreatePreferences(input.userId);
    if (!isTypeEnabled(pref as Record<string, any>, input.type)) return null;

    let row;
    try {
      row = await prisma.notification.create({
        data: {
          userId: input.userId,
          type: input.type,
          titleKey: input.titleKey,
          bodyKey: input.bodyKey,
          params: input.params ?? undefined,
          linkPath: input.linkPath ?? null,
          localDate: input.localDate ?? null,
          dedupeKey: input.dedupeKey
        }
      });
    } catch (err) {
      if (isPrismaUniqueError(err)) return null;
      throw err;
    }

    await deliverPush(input.userId, row as Record<string, any>).catch(() => undefined);
    return serializeNotification(row as Record<string, any>);
  }

  async function listNotifications(userId: string, options: { limit?: number; offset?: number } = {}) {
    const take = Math.min(Math.max(options.limit ?? 40, 1), 100);
    const skip = Math.max(options.offset ?? 0, 0);
    const [items, unreadCount] = await Promise.all([
      prisma.notification.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
        skip,
        take
      }),
      prisma.notification.count({ where: { userId, readAt: null } })
    ]);
    return {
      items: items.map((n) => serializeNotification(n as Record<string, any>)),
      unreadCount
    };
  }

  async function getUnreadCount(userId: string) {
    const count = await prisma.notification.count({ where: { userId, readAt: null } });
    return { unreadCount: count };
  }

  async function markRead(userId: string, notificationId: string) {
    const existing = await prisma.notification.findFirst({
      where: { id: notificationId, userId }
    });
    if (!existing) {
      throw new AppError(404, 'NOTIFICATION_NOT_FOUND', 'Notification not found.');
    }
    const updated = await prisma.notification.update({
      where: { id: notificationId },
      data: { readAt: existing.readAt ?? clock() }
    });
    const unreadCount = await prisma.notification.count({ where: { userId, readAt: null } });
    return { notification: serializeNotification(updated as Record<string, any>), unreadCount };
  }

  async function markAllRead(userId: string) {
    const now = clock();
    await prisma.notification.updateMany({
      where: { userId, readAt: null },
      data: { readAt: now }
    });
    return { unreadCount: 0 };
  }

  async function cancelUnreadDailyReminders(userId: string, localDate: string) {
    await prisma.notification.deleteMany({
      where: {
        userId,
        localDate,
        readAt: null,
        type: { in: REMINDER_NOTIFICATION_TYPES }
      }
    });
  }

  async function handleReadingCompleted(input: {
    userId: string;
    assignmentId: string;
    kuralNumber: number;
    assignedDate: string;
    localDate: string;
    streak: {
      currentStreak: number;
      longestStreak: number;
      totalCompleted: number;
    };
  }) {
    const created: Array<ReturnType<typeof serializeNotification>> = [];
    const chapter = getChapterForKural(input.kuralNumber);
    const section = getSectionById(chapter.sectionId);

    // A completed reading always cancels any unread reminder still pending for that day.
    await cancelUnreadDailyReminders(input.userId, input.localDate).catch(() => undefined);

    const completion = await createNotification({
      userId: input.userId,
      type: 'READING_COMPLETED',
      titleKey: NOTIFICATION_TITLES.readingCompleted,
      bodyKey: NOTIFICATION_BODIES.readingCompleted,
      params: { kuralNumber: input.kuralNumber, date: input.assignedDate },
      linkPath: '/history',
      localDate: input.localDate,
      dedupeKey: `reading_completed:${input.assignmentId}`
    });
    if (completion) created.push(completion);

    const completions = await prisma.readingCompletion.findMany({
      where: { userId: input.userId },
      select: { kuralId: true }
    });
    const completedKuralIds = new Set(completions.map((c) => c.kuralId));
    const totalCompleted = completions.length;

    const chapterKuralsCompleted = Array.from(completedKuralIds).filter(
      (k) => k >= chapter.startKural && k <= chapter.endKural
    ).length;
    if (chapterKuralsCompleted >= 10) {
      const milestone = await createNotification({
        userId: input.userId,
        type: 'MILESTONE_ACHIEVED',
        titleKey: NOTIFICATION_TITLES.chapterCompleted,
        bodyKey: NOTIFICATION_BODIES.chapterCompleted,
        params: { chapter: chapter.number, chapterName: chapter.nameTa },
        linkPath: `/journey/${chapter.number}`,
        localDate: input.localDate,
        dedupeKey: `milestone:chapter:${chapter.number}`
      });
      if (milestone) created.push(milestone);
    }

    const sectionKuralsCompleted = Array.from(completedKuralIds).filter(
      (k) => k >= section.startKural && k <= section.endKural
    ).length;
    if (sectionKuralsCompleted >= section.kuralCount) {
      const milestone = await createNotification({
        userId: input.userId,
        type: 'MILESTONE_ACHIEVED',
        titleKey: NOTIFICATION_TITLES.sectionCompleted,
        bodyKey: NOTIFICATION_BODIES.sectionCompleted,
        params: { sectionName: section.nameTa },
        linkPath: '/journey',
        localDate: input.localDate,
        dedupeKey: `milestone:section:${section.code}`
      });
      if (milestone) created.push(milestone);
    }

    if (STREAK_MILESTONES.includes(input.streak.currentStreak)) {
      const milestone = await createNotification({
        userId: input.userId,
        type: 'MILESTONE_ACHIEVED',
        titleKey: NOTIFICATION_TITLES.streakMilestone,
        bodyKey: NOTIFICATION_BODIES.streakMilestone,
        params: { days: input.streak.currentStreak },
        linkPath: '/streak',
        localDate: input.localDate,
        dedupeKey: `milestone:streak:${input.streak.currentStreak}`
      });
      if (milestone) created.push(milestone);
    }

    for (const percent of JOURNEY_PROGRESS_MILESTONES) {
      const threshold = Math.ceil((TOTAL_KURALS * percent) / 100);
      if (totalCompleted >= threshold) {
        const milestone = await createNotification({
          userId: input.userId,
          type: 'MILESTONE_ACHIEVED',
          titleKey: NOTIFICATION_TITLES.journeyMilestone,
          bodyKey: NOTIFICATION_BODIES.journeyMilestone,
          params: { percent },
          linkPath: '/journey',
          localDate: input.localDate,
          dedupeKey: `milestone:journey:${percent}`
        });
        if (milestone) created.push(milestone);
      }
    }

    return { created };
  }

  async function handleCirclePerfectDay(input: {
    circleId: string;
    circleName: string;
    assignedDate: string;
    kuralNumber: number;
    memberUserIds: string[];
  }) {
    const created = [];
    for (const userId of new Set(input.memberUserIds)) {
      const notification = await createNotification({
        userId,
        type: 'GROUP_PROGRESS_UPDATE',
        titleKey: NOTIFICATION_TITLES.groupProgress,
        bodyKey: NOTIFICATION_BODIES.groupProgress,
        params: { circleName: input.circleName, kuralNumber: input.kuralNumber },
        linkPath: `/together/${input.circleId}`,
        localDate: input.assignedDate,
        dedupeKey: `group_perfect:${input.circleId}:${input.assignedDate}`
      });
      if (notification) created.push(notification);
    }
    return { created };
  }

  async function createCircleInvitationNotification(input: {
    invitedUserId: string;
    inviterUsername: string;
    circleId: string;
    circleName: string;
    invitationId: string;
    localDate: string;
  }) {
    return createNotification({
      userId: input.invitedUserId,
      type: 'CIRCLE_INVITATION',
      titleKey: NOTIFICATION_TITLES.circleInvitation,
      bodyKey: NOTIFICATION_BODIES.circleInvitation,
      params: { circleName: input.circleName, invitedBy: input.inviterUsername },
      linkPath: '/together',
      localDate: input.localDate,
      dedupeKey: `circle_invitation:${input.invitationId}`
    });
  }

  async function savePushSubscription(
    userId: string,
    input: { endpoint: string; keys: { p256dh: string; auth: string } },
    userAgent?: string
  ) {
    if (!/^https:\/\//i.test(input.endpoint)) {
      throw new AppError(400, 'INVALID_PUSH_ENDPOINT', 'Push subscription endpoint must use HTTPS.');
    }
    const existing = await prisma.pushSubscription.findUnique({
      where: { endpoint: input.endpoint }
    });

    if (existing) {
      // Same browser, possibly a different signed-in reader: bind it to the current account.
      return prisma.pushSubscription.update({
        where: { endpoint: input.endpoint },
        data: {
          userId,
          p256dh: input.keys.p256dh,
          auth: input.keys.auth,
          userAgent: userAgent ?? null,
          failureCount: 0,
          lastUsedAt: null
        }
      });
    }

    return prisma.pushSubscription.create({
      data: {
        userId,
        endpoint: input.endpoint,
        p256dh: input.keys.p256dh,
        auth: input.keys.auth,
        userAgent: userAgent ?? null
      }
    });
  }

  async function removePushSubscription(userId: string, endpoint: string) {
    await prisma.pushSubscription.deleteMany({ where: { userId, endpoint } });
  }

  async function removeAllPushSubscriptions(userId: string) {
    await prisma.pushSubscription.deleteMany({ where: { userId } });
  }

  /**
   * Returns derived completion info for tests and internal callers without exposing secrets.
   */
  function isPushConfigured() {
    return pushConfigured;
  }

  function toDbDate(date: string) {
    return dateStringToDbDate(date);
  }

  function fromDbDate(date: Date) {
    return dbDateToDateString(date);
  }

  return {
    getPushPublicConfig,
    isPushConfigured,
    getPreferences,
    updatePreferences,
    listNotifications,
    getUnreadCount,
    markRead,
    markAllRead,
    createNotification,
    cancelUnreadDailyReminders,
    handleReadingCompleted,
    handleCirclePerfectDay,
    createCircleInvitationNotification,
    savePushSubscription,
    removePushSubscription,
    removeAllPushSubscriptions,
    toDbDate,
    fromDbDate
  };
}

export type NotificationService = ReturnType<typeof createNotificationService>;
