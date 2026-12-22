import React from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { I18nProvider } from '@/i18n';
import Notifications from '@/app/notifications/page';
import { NotificationBell, notifyNotificationsChanged } from '@/components/oolaichuvadi/NotificationBell';
import type {
  NotificationItem,
  NotificationPreferences
} from '@/lib/types';

const state = vi.hoisted(() => ({
  api: vi.fn(),
  calls: [] as Array<{ url: string; options?: RequestInit }>,
  items: [] as NotificationItem[],
  prefs: null as NotificationPreferences | null,
  unreadCount: 2,
  pushEnabled: false,
  push: {
    supported: true,
    permission: 'default' as NotificationPermission,
    subscribed: false,
    subscribe: vi.fn(),
    unsubscribe: vi.fn()
  },
  testUser: {
    id: 'reader-1',
    username: 'reader',
    timezone: 'Asia/Kolkata',
    preferredLanguage: 'en',
    journeyStartDate: '2026-12-01',
    createdAt: '2026-12-01T00:00:00.000Z'
  }
}));

vi.mock('@/lib/auth-context', () => ({
  useAuth: () => ({
    user: state.testUser,
    loading: false,
    stats: null,
    setSessionUser: vi.fn(),
    refresh: vi.fn(),
    logout: vi.fn()
  })
}));

vi.mock('@/lib/api', () => ({
  ApiError: class ApiError extends Error {
    status = 400;
    code = 'ERROR';
  },
  apiFetch: (url: string, options?: RequestInit) => {
    state.calls.push({ url, options });
    return state.api(url, options);
  }
}));

vi.mock('next/navigation', () => ({
  usePathname: () => '/notifications',
  useParams: () => ({}),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() })
}));

vi.mock('@/lib/push', () => ({
  isPushSupported: () => state.push.supported,
  getNotificationPermission: () =>
    state.push.supported ? state.push.permission : 'unsupported',
  hasActivePushSubscription: async () => state.push.subscribed,
  subscribeToPush: (...args: unknown[]) =>
    (state.push.subscribe as (...a: unknown[]) => unknown)(...args),
  unsubscribeFromPush: () => state.push.unsubscribe()
}));

function basePreferences(): NotificationPreferences {
  return {
    dailyReminderEnabled: true,
    reminderTime: '20:00',
    timezone: 'Asia/Kolkata',
    secondReminderEnabled: true,
    streakAtRiskEnabled: true,
    completionNotificationsEnabled: true,
    milestoneNotificationsEnabled: true,
    invitationNotificationsEnabled: true,
    groupUpdatesEnabled: true,
    pushEnabled: true,
    quietHoursEnabled: true,
    quietHoursStart: '22:00',
    quietHoursEnd: '07:00',
    pushConfigured: false,
    pushSubscriptionCount: 0
  };
}

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem('thirukkural.language', 'en');
  state.calls = [];
  state.items = [
    {
      id: 'n1',
      type: 'DAILY_REMINDER',
      titleKey: "Today's Kural is waiting",
      bodyKey: 'A new day, a new Kural. Take a quiet moment for today\'s Thirukkural.',
      params: { kuralNumber: 1 },
      linkPath: '/',
      localDate: '2026-12-01',
      readAt: null,
      isRead: false,
      createdAt: '2026-12-01T04:00:00.000Z'
    },
    {
      id: 'n2',
      type: 'MILESTONE_ACHIEVED',
      titleKey: 'Chapter completed',
      bodyKey:
        'You have completed Chapter {chapter} · {chapterName}. Continue your journey whenever you are ready.',
      params: { chapter: 1, chapterName: 'கடவுள் வாழ்த்து' },
      linkPath: '/journey/1',
      localDate: '2026-12-01',
      readAt: null,
      isRead: false,
      createdAt: '2026-12-01T04:05:00.000Z'
    }
  ];
  state.prefs = basePreferences();
  state.unreadCount = 2;
  state.pushEnabled = false;
  state.push.supported = true;
  state.push.permission = 'default';
  state.push.subscribed = false;
  state.push.subscribe.mockReset();
  state.push.unsubscribe.mockReset();
  state.push.subscribe.mockImplementation(async () => {
    state.push.permission = 'granted';
    return {
      endpoint: 'https://push.example/subscription-1',
      keys: { p256dh: 'test-p256dh', auth: 'test-auth' }
    };
  });
  state.push.unsubscribe.mockImplementation(async () => 'https://push.example/subscription-1');
  state.api.mockReset();
  state.api.mockImplementation(async (url: string, options?: RequestInit) => {
    const method = options?.method ?? 'GET';
    if (url === '/api/notifications?limit=100') {
      return { items: state.items, unreadCount: state.unreadCount };
    }
    if (url === '/api/notifications/unread-count') {
      return { unreadCount: state.unreadCount };
    }
    if (url === '/api/notifications/preferences' && method === 'GET') {
      return { preferences: state.prefs };
    }
    if (url === '/api/notifications/preferences' && method === 'PATCH') {
      const patch = JSON.parse(String(options?.body)) as Partial<NotificationPreferences>;
      state.prefs = { ...state.prefs!, ...patch };
      return { preferences: state.prefs };
    }
    if (url === '/api/notifications/push/config') {
      return {
        enabled: state.pushEnabled,
        publicKey: state.pushEnabled ? 'test-public-key' : null
      };
    }
    if (url === '/api/notifications/push/subscribe' && method === 'POST') {
      state.push.subscribed = true;
      state.prefs = {
        ...state.prefs!,
        pushSubscriptionCount: state.prefs!.pushSubscriptionCount + 1
      };
      return { preferences: state.prefs };
    }
    if (url === '/api/notifications/push/unsubscribe' && method === 'POST') {
      state.push.subscribed = false;
      state.prefs = { ...state.prefs!, pushSubscriptionCount: 0 };
      return { preferences: state.prefs };
    }
    if (url.startsWith('/api/notifications/') && url.endsWith('/read') && method === 'POST') {
      const id = url.split('/')[3];
      state.items = state.items.map((item) =>
        item.id === id ? { ...item, isRead: true, readAt: '2026-12-01T05:00:00.000Z' } : item
      );
      state.unreadCount = state.items.filter((item) => !item.isRead).length;
      return {
        notification: state.items.find((item) => item.id === id),
        unreadCount: state.unreadCount
      };
    }
    if (url === '/api/notifications/read-all' && method === 'POST') {
      state.items = state.items.map((item) => ({
        ...item,
        isRead: true,
        readAt: item.readAt ?? '2026-12-01T05:00:00.000Z'
      }));
      state.unreadCount = 0;
      return { unreadCount: 0 };
    }
    throw new Error(`Unexpected request: ${method} ${url}`);
  });
});

afterEach(() => cleanup());

describe('Notification centre', () => {
  it('renders localized notifications, filters categories, and marks one or all as read', async () => {
    await act(async () => {
      render(
        <I18nProvider>
          <Notifications />
        </I18nProvider>
      );
    });

    await waitFor(() => expect(screen.getByText('2 unread notifications')).toBeInTheDocument());
    expect(screen.getByText("Today's Kural is waiting")).toBeInTheDocument();
    expect(screen.getByText('Chapter completed')).toBeInTheDocument();
    expect(
      screen.getByText(/You have completed Chapter 1 · கடவுள் வாழ்த்து\. Continue your journey/)
    ).toBeInTheDocument();

    // Category filter.
    fireEvent.click(screen.getByRole('button', { name: 'Circles' }));
    expect(screen.getByText('No notifications here yet.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Milestones' }));
    expect(screen.getByText('Chapter completed')).toBeInTheDocument();
    expect(screen.queryByText("Today's Kural is waiting")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'All' }));

    // Mark the first unread notification read.
    const markButtons = screen.getAllByRole('button', { name: 'Mark as read' });
    expect(markButtons).toHaveLength(2);
    fireEvent.click(markButtons[0]!);
    await waitFor(() => expect(screen.getByText('1 unread notifications')).toBeInTheDocument());
    expect(
      state.calls.some((call) => call.url === '/api/notifications/n1/read' && call.options?.method === 'POST')
    ).toBe(true);

    // Mark all remaining notifications read.
    fireEvent.click(screen.getByRole('button', { name: 'Mark all as read' }));
    await waitFor(() => expect(screen.getByText('0 unread notifications')).toBeInTheDocument());
    expect(
      state.calls.some((call) => call.url === '/api/notifications/read-all' && call.options?.method === 'POST')
    ).toBe(true);
    expect(screen.getAllByText('Read')).toHaveLength(2);
    expect(screen.getByRole('button', { name: 'Mark all as read' })).toBeDisabled();
  });

  it('saves configurable preferences and shows the honest unconfigured push state', async () => {
    await act(async () => {
      render(
        <I18nProvider>
          <Notifications />
        </I18nProvider>
      );
    });
    await waitFor(() => expect(screen.getByText('Reminder Preferences')).toBeInTheDocument());
    expect(
      screen.getByText('Web Push is not configured on this server yet. In-app notifications still work.')
    ).toBeInTheDocument();
    expect(screen.getByText('Permission not requested yet')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Enable Web Push/ })).not.toBeInTheDocument();

    const dailyToggle = screen.getByRole('checkbox', { name: /Daily reminder/ });
    expect(dailyToggle).toBeChecked();
    fireEvent.click(dailyToggle);
    expect(dailyToggle).not.toBeChecked();

    fireEvent.change(screen.getByLabelText('Reminder time'), { target: { value: '06:45' } });
    fireEvent.change(screen.getByLabelText('Timezone'), { target: { value: 'Asia/Dubai' } });
    fireEvent.change(screen.getByLabelText('Quiet hours start'), { target: { value: '23:00' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save Preferences' }));

    await waitFor(() => {
      const patchCall = state.calls.find(
        (call) =>
          call.url === '/api/notifications/preferences' && call.options?.method === 'PATCH'
      );
      expect(patchCall).toBeTruthy();
      const payload = JSON.parse(String(patchCall!.options?.body));
      expect(payload).toMatchObject({
        dailyReminderEnabled: false,
        reminderTime: '06:45',
        timezone: 'Asia/Dubai',
        quietHoursStart: '23:00',
        quietHoursEnd: '07:00',
        quietHoursEnabled: true,
        secondReminderEnabled: true
      });
    });
    expect(screen.getByText('Notification preferences saved.')).toBeInTheDocument();
    expect(screen.getByText('Saved for Asia/Dubai.')).toBeInTheDocument();
  });

  it('subscribes and unsubscribes Web Push when configured and handles permission denial', async () => {
    state.pushEnabled = true;
    await act(async () => {
      render(
        <I18nProvider>
          <Notifications />
        </I18nProvider>
      );
    });
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Enable Web Push on this device' })).toBeInTheDocument()
    );

    fireEvent.click(screen.getByRole('button', { name: 'Enable Web Push on this device' }));
    await waitFor(() =>
      expect(screen.getByText('Browser push notifications enabled on this device.')).toBeInTheDocument()
    );
    expect(state.push.subscribe).toHaveBeenCalledWith('test-public-key');
    const subscribeCall = state.calls.find(
      (call) => call.url === '/api/notifications/push/subscribe'
    );
    expect(subscribeCall).toBeTruthy();
    expect(JSON.parse(String(subscribeCall!.options?.body))).toEqual({
      endpoint: 'https://push.example/subscription-1',
      keys: { p256dh: 'test-p256dh', auth: 'test-auth' }
    });
    expect(screen.getByText('1 · This device is subscribed')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Disable Web Push on this device' }));
    await waitFor(() =>
      expect(screen.getByText('Browser push notifications disabled on this device.')).toBeInTheDocument()
    );
    expect(state.push.unsubscribe).toHaveBeenCalled();
    const unsubscribeCall = state.calls.find(
      (call) => call.url === '/api/notifications/push/unsubscribe'
    );
    expect(unsubscribeCall).toBeTruthy();
    expect(JSON.parse(String(unsubscribeCall!.options?.body))).toEqual({
      endpoint: 'https://push.example/subscription-1'
    });

    state.push.permission = 'denied';
    state.push.subscribe.mockRejectedValueOnce(new Error('PUSH_PERMISSION_DENIED'));
    fireEvent.click(screen.getByRole('button', { name: 'Enable Web Push on this device' }));
    await waitFor(() =>
      expect(
        screen.getByText(
          'Notification permission was not granted. You can enable it in your browser settings.'
        )
      ).toBeInTheDocument()
    );
  });

  it('shows an honest unsupported message when the browser lacks Web Push', async () => {
    state.push.supported = false;
    await act(async () => {
      render(
        <I18nProvider>
          <Notifications />
        </I18nProvider>
      );
    });
    await waitFor(() => expect(screen.getByText('Reminder Preferences')).toBeInTheDocument());
    expect(screen.getByText('Not supported in this browser')).toBeInTheDocument();
    expect(
      screen.getByText('Web Push is not supported in this browser.')
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Web Push/ })).not.toBeInTheDocument();
  });
});

describe('Notification bell', () => {
  it('shows unread count and refreshes when notifications change', async () => {
    state.unreadCount = 3;
    await act(async () => {
      render(
        <I18nProvider>
          <NotificationBell />
        </I18nProvider>
      );
    });
    await waitFor(() =>
      expect(screen.getByRole('link', { name: 'Notifications · 3 unread' })).toHaveAttribute(
        'href',
        '/notifications'
      )
    );

    state.unreadCount = 0;
    act(() => notifyNotificationsChanged());
    await waitFor(() =>
      expect(screen.getByRole('link', { name: 'Notifications' })).toBeInTheDocument()
    );
  });
});
