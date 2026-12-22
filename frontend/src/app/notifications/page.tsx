'use client';

import { useI18n } from '@/i18n';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  Bell,
  BellRing,
  BookOpenCheck,
  CheckCheck,
  CheckCircle2,
  Circle,
  Clock,
  Loader2,
  Mail,
  MailOpen,
  Save,
  ShieldCheck,
  Smartphone,
  Trophy,
  Users
} from 'lucide-react';
import { ApiError, apiFetch } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import type {
  NotificationItem,
  NotificationListResponse,
  NotificationPreferences,
  NotificationType,
  PushPublicConfig
} from '@/lib/types';
import {
  getNotificationPermission,
  hasActivePushSubscription,
  isPushSupported,
  subscribeToPush,
  unsubscribeFromPush
} from '@/lib/push';
import {
  ManuscriptError,
  ManuscriptLoading,
  OolaichuvadiPage,
  PalmLeafCard,
  SignInPrompt
} from '@/components/oolaichuvadi';
import { notifyNotificationsChanged } from '@/components/oolaichuvadi/NotificationBell';

type NotificationCategory = 'reminders' | 'reading' | 'milestones' | 'circles';
type FilterValue = 'all' | NotificationCategory;

const FILTERS: FilterValue[] = ['all', 'reminders', 'reading', 'milestones', 'circles'];

const TIMEZONES = [
  'Asia/Kolkata',
  'UTC',
  'Asia/Dubai',
  'Asia/Singapore',
  'Europe/London',
  'Europe/Berlin',
  'America/New_York',
  'America/Chicago',
  'America/Los_Angeles',
  'Australia/Sydney'
];

function categoryFor(type: NotificationType): NotificationCategory {
  switch (type) {
    case 'DAILY_REMINDER':
    case 'INCOMPLETE_REMINDER':
    case 'STREAK_AT_RISK':
      return 'reminders';
    case 'READING_COMPLETED':
      return 'reading';
    case 'MILESTONE_ACHIEVED':
      return 'milestones';
    case 'CIRCLE_INVITATION':
    case 'GROUP_PROGRESS_UPDATE':
      return 'circles';
    default:
      return 'reading';
  }
}

function typeLabelKey(type: NotificationType): string {
  switch (type) {
    case 'DAILY_REMINDER':
      return 'Daily reminder';
    case 'INCOMPLETE_REMINDER':
      return 'Not completed reminder';
    case 'STREAK_AT_RISK':
      return 'Streak at risk';
    case 'READING_COMPLETED':
      return 'Completion confirmation';
    case 'MILESTONE_ACHIEVED':
      return 'Milestone';
    case 'CIRCLE_INVITATION':
      return 'Circle invitation';
    case 'GROUP_PROGRESS_UPDATE':
      return 'Group progress';
    default:
      return 'Notification';
  }
}

function filterLabelKey(filter: FilterValue): string {
  switch (filter) {
    case 'all':
      return 'All';
    case 'reminders':
      return 'Reminders';
    case 'reading':
      return 'Reading';
    case 'milestones':
      return 'Milestones';
    case 'circles':
      return 'Circles';
  }
}

function NotificationTypeIcon({ type }: { type: NotificationType }) {
  const cls = 'h-4 w-4';
  switch (type) {
    case 'DAILY_REMINDER':
    case 'INCOMPLETE_REMINDER':
      return <BellRing className={cls} aria-hidden="true" />;
    case 'STREAK_AT_RISK':
      return <AlertTriangle className={cls} aria-hidden="true" />;
    case 'READING_COMPLETED':
      return <BookOpenCheck className={cls} aria-hidden="true" />;
    case 'MILESTONE_ACHIEVED':
      return <Trophy className={cls} aria-hidden="true" />;
    case 'CIRCLE_INVITATION':
    case 'GROUP_PROGRESS_UPDATE':
      return <Users className={cls} aria-hidden="true" />;
    default:
      return <Bell className={cls} aria-hidden="true" />;
  }
}

function permissionLabelKey(permission: NotificationPermission | 'unsupported'): string {
  switch (permission) {
    case 'granted':
      return 'Permission granted';
    case 'denied':
      return 'Permission blocked';
    case 'default':
      return 'Permission not requested yet';
    default:
      return 'Not supported in this browser';
  }
}

function pushErrorKey(err: unknown): string {
  const message = err instanceof Error ? err.message : '';
  if (message === 'PUSH_PERMISSION_DENIED') {
    return 'Notification permission was not granted. You can enable it in your browser settings.';
  }
  if (message === 'PUSH_UNSUPPORTED') {
    return 'Web Push is not supported in this browser.';
  }
  if (message === 'PUSH_NOT_CONFIGURED') {
    return 'Web Push is not configured on this server yet. In-app notifications still work.';
  }
  if (err instanceof ApiError) return err.message;
  return 'Could not update browser push notifications.';
}

export default function NotificationsPage() {
  const { t, formatDate, errorKey } = useI18n();
  const { user, loading: authLoading } = useAuth();

  const [items, setItems] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [preferences, setPreferences] = useState<NotificationPreferences | null>(null);
  const [pushConfig, setPushConfig] = useState<PushPublicConfig | null>(null);
  const [filter, setFilter] = useState<FilterValue>('all');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const [busyNotificationId, setBusyNotificationId] = useState<string | null>(null);
  const [markingAll, setMarkingAll] = useState(false);

  const [permission, setPermission] = useState<NotificationPermission | 'unsupported'>('unsupported');
  const [subscribed, setSubscribed] = useState(false);
  const [pushBusy, setPushBusy] = useState(false);
  const [pushSupported, setPushSupported] = useState(false);

  useEffect(() => {
    setPushSupported(isPushSupported());
  }, []);

  const refreshBrowserPushState = useCallback(async () => {
    setPermission(getNotificationPermission());
    try {
      setSubscribed(await hasActivePushSubscription());
    } catch {
      setSubscribed(false);
    }
  }, []);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [listRes, prefsRes, pushRes] = await Promise.all([
        apiFetch<NotificationListResponse>('/api/notifications?limit=100'),
        apiFetch<{ preferences: NotificationPreferences }>('/api/notifications/preferences'),
        apiFetch<PushPublicConfig>('/api/notifications/push/config')
      ]);
      setItems(listRes.items);
      setUnreadCount(listRes.unreadCount);
      setPreferences(prefsRes.preferences);
      setPushConfig(pushRes);
      await refreshBrowserPushState();
    } catch (err) {
      setError(
        err instanceof ApiError ? errorKey(err.message) : 'Could not load notifications.'
      );
    } finally {
      setLoading(false);
    }
  }, [errorKey, refreshBrowserPushState]);

  useEffect(() => {
    if (!authLoading && user) {
      void loadAll();
    }
  }, [authLoading, user, loadAll]);

  const visibleItems = useMemo(() => {
    if (filter === 'all') return items;
    return items.filter((item) => categoryFor(item.type) === filter);
  }, [items, filter]);

  async function markRead(item: NotificationItem) {
    if (item.isRead) return;
    setBusyNotificationId(item.id);
    try {
      const result = await apiFetch<{
        notification: NotificationItem;
        unreadCount: number;
      }>(`/api/notifications/${item.id}/read`, { method: 'POST' });
      setItems((current) =>
        current.map((existing) =>
          existing.id === item.id ? result.notification : existing
        )
      );
      setUnreadCount(result.unreadCount);
      notifyNotificationsChanged();
    } catch (err) {
      setActionError(
        err instanceof ApiError ? errorKey(err.message) : 'Could not update this notification.'
      );
    } finally {
      setBusyNotificationId(null);
    }
  }

  async function markAllRead() {
    setMarkingAll(true);
    setActionError(null);
    try {
      await apiFetch('/api/notifications/read-all', { method: 'POST' });
      const now = new Date().toISOString();
      setItems((current) =>
        current.map((item) => (item.isRead ? item : { ...item, isRead: true, readAt: now }))
      );
      setUnreadCount(0);
      setActionSuccess('All notifications marked as read.');
      notifyNotificationsChanged();
    } catch (err) {
      setActionError(
        err instanceof ApiError ? errorKey(err.message) : 'Could not mark notifications as read.'
      );
    } finally {
      setMarkingAll(false);
    }
  }

  function updatePreferences<K extends keyof NotificationPreferences>(
    key: K,
    value: NotificationPreferences[K]
  ) {
    setPreferences((current) => (current ? { ...current, [key]: value } : current));
    setActionSuccess(null);
  }

  async function savePreferences() {
    if (!preferences) return;
    setSaving(true);
    setActionError(null);
    setActionSuccess(null);
    try {
      const payload = {
        dailyReminderEnabled: preferences.dailyReminderEnabled,
        reminderTime: preferences.reminderTime,
        timezone: preferences.timezone,
        secondReminderEnabled: preferences.secondReminderEnabled,
        streakAtRiskEnabled: preferences.streakAtRiskEnabled,
        completionNotificationsEnabled: preferences.completionNotificationsEnabled,
        milestoneNotificationsEnabled: preferences.milestoneNotificationsEnabled,
        invitationNotificationsEnabled: preferences.invitationNotificationsEnabled,
        groupUpdatesEnabled: preferences.groupUpdatesEnabled,
        pushEnabled: preferences.pushEnabled,
        quietHoursEnabled: preferences.quietHoursEnabled,
        quietHoursStart: preferences.quietHoursStart,
        quietHoursEnd: preferences.quietHoursEnd
      };
      const result = await apiFetch<{ preferences: NotificationPreferences }>(
        '/api/notifications/preferences',
        { method: 'PATCH', body: JSON.stringify(payload) }
      );
      setPreferences(result.preferences);
      setActionSuccess('Notification preferences saved.');
    } catch (err) {
      setActionError(
        err instanceof ApiError ? errorKey(err.message) : 'Could not save notification preferences.'
      );
    } finally {
      setSaving(false);
    }
  }

  async function enableBrowserPush() {
    if (!pushConfig?.publicKey) return;
    setPushBusy(true);
    setActionError(null);
    setActionSuccess(null);
    try {
      const subscription = await subscribeToPush(pushConfig.publicKey);
      const result = await apiFetch<{ preferences: NotificationPreferences }>(
        '/api/notifications/push/subscribe',
        { method: 'POST', body: JSON.stringify(subscription) }
      );
      setPreferences(result.preferences);
      setSubscribed(true);
      setPermission(getNotificationPermission());
      setActionSuccess('Browser push notifications enabled on this device.');
    } catch (err) {
      setActionError(pushErrorKey(err));
      await refreshBrowserPushState();
    } finally {
      setPushBusy(false);
    }
  }

  async function disableBrowserPush() {
    setPushBusy(true);
    setActionError(null);
    setActionSuccess(null);
    try {
      const endpoint = await unsubscribeFromPush();
      if (endpoint) {
        const result = await apiFetch<{ preferences: NotificationPreferences }>(
          '/api/notifications/push/unsubscribe',
          { method: 'POST', body: JSON.stringify({ endpoint }) }
        );
        setPreferences(result.preferences);
      }
      setSubscribed(false);
      await refreshBrowserPushState();
      setActionSuccess('Browser push notifications disabled on this device.');
    } catch (err) {
      setActionError(pushErrorKey(err));
    } finally {
      setPushBusy(false);
    }
  }

  return (
    <OolaichuvadiPage
      eyebrow={t('Notification Centre')}
      title={t('அறிவிப்புகள் · Notifications')}
      subtitle={t('Gentle reading reminders, milestones, and private circle updates — delivered in your timezone.')}
      maxWidth="wide"
    >
      {authLoading ? (
        <ManuscriptLoading />
      ) : !user ? (
        <SignInPrompt feature={t('your notifications')} />
      ) : loading && items.length === 0 && !preferences ? (
        <ManuscriptLoading label={t('Loading notifications…')} />
      ) : error ? (
        <ManuscriptError message={t(error)} onRetry={() => void loadAll()} />
      ) : (
        <div className="space-y-8">
          {actionError ? (
            <div role="alert" className="rounded-sm border border-manuscript-dark bg-manuscript-card px-4 py-3 text-sm text-manuscript-dark">
              {t(actionError)}
            </div>
          ) : null}
          {actionSuccess ? (
            <div role="status" className="rounded-sm border border-manuscript-border bg-manuscript-card px-4 py-3 text-sm text-manuscript-dark flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-manuscript-accent" aria-hidden="true" />
              <span>{t(actionSuccess)}</span>
            </div>
          ) : null}

          <section aria-labelledby="notification-centre-heading" className="space-y-4">
            <PalmLeafCard variant="surface" className="space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2
                    id="notification-centre-heading"
                    className="font-serif text-xl font-semibold text-manuscript-ink inline-flex items-center gap-2"
                  >
                    <Bell className="h-5 w-5 text-manuscript-accent" aria-hidden="true" />
                    {t('Notifications')}
                  </h2>
                  <p className="text-xs text-manuscript-muted mt-1" role="status">
                    {t('{count} unread notifications', { count: unreadCount })}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void markAllRead()}
                  disabled={markingAll || unreadCount === 0}
                  className="inline-flex items-center gap-1.5 rounded-sm border border-manuscript-border bg-manuscript-card hover:bg-manuscript-surface px-3 py-2 text-xs font-medium text-manuscript-dark cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {markingAll ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  {t('Mark all as read')}
                </button>
              </div>

              <div className="flex flex-wrap gap-1.5" role="group" aria-label={t('Notification categories')}>
                {FILTERS.map((value) => (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={filter === value}
                    onClick={() => setFilter(value)}
                    className={`rounded-sm border px-3 py-1.5 text-xs font-medium cursor-pointer transition-colors ${
                      filter === value
                        ? 'border-manuscript-dark bg-manuscript-accent text-manuscript-surface'
                        : 'border-manuscript-border bg-manuscript-bg/60 text-manuscript-muted hover:text-manuscript-ink'
                    }`}
                  >
                    {t(filterLabelKey(value))}
                  </button>
                ))}
              </div>

              {visibleItems.length === 0 ? (
                <div className="rounded-sm border border-dashed border-manuscript-border bg-manuscript-bg/40 px-4 py-8 text-center">
                  <Bell className="h-6 w-6 text-manuscript-muted mx-auto mb-2" aria-hidden="true" />
                  <p className="font-serif text-base text-manuscript-ink">
                    {t('No notifications here yet.')}
                  </p>
                  <p className="text-xs text-manuscript-muted mt-1">
                    {t('Reminders, reading confirmations, milestones, and private circle updates will appear here.')}
                  </p>
                </div>
              ) : (
                <ul className="space-y-2.5">
                  {visibleItems.map((item) => (
                    <li
                      key={item.id}
                      className={`rounded-sm border px-3.5 py-3 transition-colors ${
                        item.isRead
                          ? 'border-manuscript-border/60 bg-manuscript-bg/35'
                          : 'border-manuscript-accent bg-manuscript-surface'
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        <span
                          className={`mt-0.5 shrink-0 rounded-sm border p-1.5 ${
                            item.isRead
                              ? 'border-manuscript-border/60 bg-manuscript-bg text-manuscript-muted'
                              : 'border-manuscript-border bg-manuscript-card text-manuscript-dark'
                          }`}
                        >
                          <NotificationTypeIcon type={item.type} />
                        </span>
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                            {!item.isRead ? (
                              <span
                                className="inline-block h-2 w-2 rounded-full bg-manuscript-accent"
                                aria-label={t('Unread')}
                              />
                            ) : null}
                            <span className="text-[10px] uppercase tracking-[0.08em] text-manuscript-accent font-medium">
                              {t(typeLabelKey(item.type))}
                            </span>
                            <span className="text-[10px] text-manuscript-muted">
                              · {formatDate(item.localDate ?? item.createdAt)}
                            </span>
                          </div>
                          <p className="font-serif text-base font-semibold text-manuscript-ink">
                            {t(item.titleKey, item.params ?? undefined)}
                          </p>
                          <p className="text-sm text-manuscript-muted leading-relaxed">
                            {t(item.bodyKey, item.params ?? undefined)}
                          </p>
                          <div className="flex flex-wrap items-center gap-2 pt-1">
                            {item.linkPath ? (
                              <Link
                                href={item.linkPath}
                                onClick={() => void markRead(item)}
                                className="inline-flex items-center gap-1 text-xs font-medium text-manuscript-accent hover:text-manuscript-dark underline underline-offset-4"
                              >
                                {t('Open')}
                              </Link>
                            ) : null}
                            {!item.isRead ? (
                              <button
                                type="button"
                                disabled={busyNotificationId === item.id}
                                onClick={() => void markRead(item)}
                                className="inline-flex items-center gap-1 rounded-sm border border-manuscript-border bg-manuscript-card px-2.5 py-1 text-[11px] font-medium text-manuscript-dark cursor-pointer disabled:opacity-60"
                              >
                                {busyNotificationId === item.id ? (
                                  <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                                ) : (
                                  <MailOpen className="h-3 w-3" aria-hidden="true" />
                                )}
                                {t('Mark as read')}
                              </button>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-[11px] text-manuscript-muted">
                                <Mail className="h-3 w-3" aria-hidden="true" />
                                {t('Read')}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </PalmLeafCard>
          </section>

          <section aria-labelledby="notification-preferences-heading" className="space-y-4">
            <PalmLeafCard variant="card" className="space-y-5">
              <div>
                <h2
                  id="notification-preferences-heading"
                  className="font-serif text-xl font-semibold text-manuscript-ink inline-flex items-center gap-2"
                >
                  <Clock className="h-5 w-5 text-manuscript-accent" aria-hidden="true" />
                  {t('Reminder Preferences')}
                </h2>
                <p className="text-xs text-manuscript-muted mt-1">
                  {t('Choose when and how you would like to be reminded. Reminders are only sent if today’s Kural is still unread.')}
                </p>
              </div>

              {preferences ? (
                <div className="space-y-5">
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    <label className="flex flex-col gap-1.5 text-xs font-medium text-manuscript-ink">
                      {t('Reminder time')}
                      <input
                        type="time"
                        value={preferences.reminderTime}
                        onChange={(event) => updatePreferences('reminderTime', event.target.value)}
                        className="rounded-sm border border-manuscript-border bg-manuscript-surface px-3 py-2 text-sm text-manuscript-ink"
                      />
                    </label>
                    <label className="flex flex-col gap-1.5 text-xs font-medium text-manuscript-ink">
                      {t('Timezone')}
                      <input
                        type="text"
                        list="notification-timezone-options"
                        value={preferences.timezone}
                        onChange={(event) => updatePreferences('timezone', event.target.value)}
                        className="rounded-sm border border-manuscript-border bg-manuscript-surface px-3 py-2 text-sm text-manuscript-ink"
                      />
                      <datalist id="notification-timezone-options">
                        {TIMEZONES.map((zone) => (
                          <option key={zone} value={zone} />
                        ))}
                      </datalist>
                    </label>
                    <div className="grid grid-cols-2 gap-3">
                      <label className="flex flex-col gap-1.5 text-xs font-medium text-manuscript-ink">
                        {t('Quiet hours start')}
                        <input
                          type="time"
                          value={preferences.quietHoursStart}
                          disabled={!preferences.quietHoursEnabled}
                          onChange={(event) => updatePreferences('quietHoursStart', event.target.value)}
                          className="rounded-sm border border-manuscript-border bg-manuscript-surface px-2.5 py-2 text-sm text-manuscript-ink disabled:opacity-50"
                        />
                      </label>
                      <label className="flex flex-col gap-1.5 text-xs font-medium text-manuscript-ink">
                        {t('Quiet hours end')}
                        <input
                          type="time"
                          value={preferences.quietHoursEnd}
                          disabled={!preferences.quietHoursEnabled}
                          onChange={(event) => updatePreferences('quietHoursEnd', event.target.value)}
                          className="rounded-sm border border-manuscript-border bg-manuscript-surface px-2.5 py-2 text-sm text-manuscript-ink disabled:opacity-50"
                        />
                      </label>
                    </div>
                  </div>

                  <fieldset className="space-y-2.5">
                    <legend className="text-xs font-medium uppercase tracking-[0.08em] text-manuscript-accent mb-2">
                      {t('Notification types')}
                    </legend>
                    {(
                      [
                        ['dailyReminderEnabled', 'Daily reminder', 'A calm reminder at your chosen time if today’s Kural is unread.'],
                        ['secondReminderEnabled', 'Not completed reminder', 'A gentle follow-up later if today’s reading is still pending.'],
                        ['streakAtRiskEnabled', 'Streak at risk', 'A warning when an active reading streak could be lost today.'],
                        ['completionNotificationsEnabled', 'Completion confirmation', 'Confirm when your reading is recorded.'],
                        ['milestoneNotificationsEnabled', 'Milestone celebrations', 'Celebrate chapter, section, streak, and journey milestones.'],
                        ['invitationNotificationsEnabled', 'Circle invitations', 'Tell you when someone invites you to a private circle.'],
                        ['groupUpdatesEnabled', 'Group progress updates', 'Tell you when everyone in a private circle completes the shared Kural.'],
                        ['quietHoursEnabled', 'Quiet hours', 'Pause reminders during your quiet hours.'],
                        ['pushEnabled', 'Web Push delivery', 'Also deliver notifications to subscribed browsers and devices.']
                      ] as Array<[keyof NotificationPreferences, string, string]>
                    ).map(([key, labelKey, descriptionKey]) => (
                      <label
                        key={key}
                        className="flex items-start gap-2.5 rounded-sm border border-manuscript-border/60 bg-manuscript-surface/60 px-3 py-2.5 text-xs cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={Boolean(preferences[key])}
                          onChange={(event) => updatePreferences(key, event.target.checked as never)}
                          className="mt-0.5 h-4 w-4 accent-manuscript-accent"
                        />
                        <span>
                          <span className="block font-medium text-manuscript-ink">{t(labelKey)}</span>
                          <span className="block text-manuscript-muted mt-0.5 leading-relaxed">{t(descriptionKey)}</span>
                        </span>
                      </label>
                    ))}
                  </fieldset>

                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={() => void savePreferences()}
                      disabled={saving}
                      className="inline-flex items-center justify-center gap-2 rounded-sm border border-manuscript-dark bg-manuscript-accent hover:bg-manuscript-dark px-4 py-2.5 text-sm font-medium text-manuscript-surface cursor-pointer disabled:opacity-60"
                    >
                      {saving ? (
                        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      ) : (
                        <Save className="h-4 w-4" aria-hidden="true" />
                      )}
                      {saving ? t('Saving…') : t('Save Preferences')}
                    </button>
                    <span className="text-[11px] text-manuscript-muted">
                      {t('Saved for {timezone}.', { timezone: preferences.timezone })}
                    </span>
                  </div>
                </div>
              ) : null}

              <div className="border-t border-manuscript-border/60 pt-4 space-y-3">
                <h3 className="font-serif text-base font-semibold text-manuscript-ink inline-flex items-center gap-2">
                  {pushSupported ? (
                    <Smartphone className="h-4 w-4 text-manuscript-accent" aria-hidden="true" />
                  ) : (
                    <ShieldCheck className="h-4 w-4 text-manuscript-accent" aria-hidden="true" />
                  )}
                  {t('Browser Push Notifications')}
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div className="rounded-sm border border-manuscript-border/70 bg-manuscript-surface/70 px-3 py-2.5">
                    <p className="text-manuscript-muted">{t('Browser permission')}</p>
                    <p className="font-medium text-manuscript-ink mt-0.5">
                      {t(permissionLabelKey(permission))}
                    </p>
                  </div>
                  <div className="rounded-sm border border-manuscript-border/70 bg-manuscript-surface/70 px-3 py-2.5">
                    <p className="text-manuscript-muted">{t('Subscribed devices')}</p>
                    <p className="font-medium text-manuscript-ink mt-0.5">
                      {preferences?.pushSubscriptionCount ?? 0}
                      {subscribed ? ` · ${t('This device is subscribed')}` : ''}
                    </p>
                  </div>
                </div>

                {!pushSupported ? (
                  <p className="text-xs text-manuscript-muted">
                    {t('Web Push is not supported in this browser.')}
                  </p>
                ) : !pushConfig?.enabled ? (
                  <p className="text-xs text-manuscript-muted leading-relaxed">
                    {t('Web Push is not configured on this server yet. In-app notifications still work.')}
                  </p>
                ) : permission === 'denied' ? (
                  <p className="text-xs text-manuscript-muted leading-relaxed">
                    {t('Notifications are blocked in your browser settings. Allow notifications for this site to enable Web Push.')}
                  </p>
                ) : (
                  <div className="flex flex-wrap items-center gap-2">
                    {subscribed ? (
                      <button
                        type="button"
                        onClick={() => void disableBrowserPush()}
                        disabled={pushBusy}
                        className="inline-flex items-center gap-1.5 rounded-sm border border-manuscript-border bg-manuscript-surface hover:bg-manuscript-card px-3 py-2 text-xs font-medium text-manuscript-dark cursor-pointer disabled:opacity-60"
                      >
                        {pushBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : <Circle className="h-3.5 w-3.5" aria-hidden="true" />}
                        {t('Disable Web Push on this device')}
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => void enableBrowserPush()}
                        disabled={pushBusy}
                        className="inline-flex items-center gap-1.5 rounded-sm border border-manuscript-dark bg-manuscript-accent hover:bg-manuscript-dark px-3 py-2 text-xs font-medium text-manuscript-surface cursor-pointer disabled:opacity-60"
                      >
                        {pushBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : <BellRing className="h-3.5 w-3.5" aria-hidden="true" />}
                        {t('Enable Web Push on this device')}
                      </button>
                    )}
                  </div>
                )}
                <p className="text-[11px] text-manuscript-muted leading-relaxed">
                  {t('In-app notifications always remain available in this centre. Web Push needs HTTPS in production and browser permission.')}
                </p>
              </div>
            </PalmLeafCard>
          </section>
        </div>
      )}
    </OolaichuvadiPage>
  );
}
