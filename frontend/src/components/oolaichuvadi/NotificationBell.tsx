'use client';

import { useI18n } from '@/i18n';
import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Bell } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';

export const NOTIFICATIONS_CHANGED_EVENT = 'thirukkural:notifications-changed';

export function notifyNotificationsChanged() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(NOTIFICATIONS_CHANGED_EVENT));
  }
}

export function NotificationBell() {
  const { t } = useI18n();
  const { user } = useAuth();
  const [unreadCount, setUnreadCount] = useState(0);

  const refreshUnread = useCallback(async () => {
    if (!user) {
      setUnreadCount(0);
      return;
    }
    try {
      const result = await apiFetch<{ unreadCount: number }>(
        '/api/notifications/unread-count'
      );
      setUnreadCount(result.unreadCount ?? 0);
    } catch {
      // A failed badge refresh should never interrupt reading.
    }
  }, [user]);

  useEffect(() => {
    if (!user) {
      setUnreadCount(0);
      return;
    }
    void refreshUnread();
    const interval = window.setInterval(() => void refreshUnread(), 60_000);
    const onFocus = () => void refreshUnread();
    const onChanged = () => void refreshUnread();
    window.addEventListener('focus', onFocus);
    window.addEventListener(NOTIFICATIONS_CHANGED_EVENT, onChanged);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener('focus', onFocus);
      window.removeEventListener(NOTIFICATIONS_CHANGED_EVENT, onChanged);
    };
  }, [user, refreshUnread]);

  if (!user) return null;

  const label =
    unreadCount > 0
      ? t('Notifications · {count} unread', { count: unreadCount })
      : t('Notifications');

  return (
    <Link
      href="/notifications"
      aria-label={label}
      title={label}
      className="relative inline-flex items-center justify-center rounded-sm border border-manuscript-border bg-manuscript-surface/70 hover:bg-manuscript-surface p-2 text-manuscript-dark"
    >
      <Bell className="h-4 w-4" aria-hidden="true" />
      {unreadCount > 0 ? (
        <span
          aria-hidden="true"
          className="absolute -top-1.5 -right-1.5 min-w-4 h-4 px-1 rounded-full bg-manuscript-accent text-manuscript-surface text-[10px] font-semibold flex items-center justify-center tabular-nums border border-manuscript-dark"
        >
          {unreadCount > 99 ? '99+' : unreadCount}
        </span>
      ) : null}
    </Link>
  );
}
