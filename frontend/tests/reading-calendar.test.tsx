import React from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { I18nProvider } from '@/i18n';
import Streak from '@/app/streak/page';
import { StreakCalendar } from '@/components/oolaichuvadi';
import type { ReadingCalendarDay, ReadingCalendarResponse } from '@/lib/types';

const state = vi.hoisted(() => ({
  api: vi.fn(),
  recovered: false,
  calls: [] as Array<{ url: string; options?: RequestInit }>,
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
  usePathname: () => '/streak',
  useParams: () => ({}),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() })
}));

function makeDay(day: number, overrides: Partial<ReadingCalendarDay>): ReadingCalendarDay {
  return {
    date: `2026-12-${String(day).padStart(2, '0')}`,
    status: 'NO_ASSIGNMENT',
    isToday: false,
    isFuture: false,
    kuralNumber: null,
    assignmentId: null,
    dayNumber: null,
    assignedDate: `2026-12-${String(day).padStart(2, '0')}`,
    completedDate: null,
    completedAt: null,
    wasOnTime: null,
    line1Ta: null,
    line2Ta: null,
    contentStatus: null,
    chapter: null,
    section: null,
    ...overrides
  };
}

function calendarFixture(): ReadingCalendarResponse {
  const days: ReadingCalendarDay[] = [];
  for (let day = 1; day <= 31; day++) {
    if (day === 1) {
      days.push(
        makeDay(day, {
          status: 'COMPLETED_ON_TIME',
          kuralNumber: 1,
          assignmentId: 'a1',
          dayNumber: 1,
          wasOnTime: true,
          completedDate: '2026-12-01',
          completedAt: '2026-12-01T04:00:00.000Z',
          line1Ta: 'அகர முதல எழுத்தெல்லாம் ஆதி',
          line2Ta: 'பகவன் முதற்றே உலகு.',
          chapter: { number: 1, nameTa: 'கடவுள் வாழ்த்து', nameEn: 'The Praise of God' },
          section: { nameTa: 'அறத்துப்பால்', nameEn: 'Virtue' }
        })
      );
    } else if (day === 2) {
      days.push(
        makeDay(day, {
          status: state.recovered ? 'COMPLETED_LATE' : 'MISSED',
          kuralNumber: 2,
          assignmentId: 'a2',
          dayNumber: 2,
          wasOnTime: state.recovered ? false : null,
          completedDate: state.recovered ? '2026-12-03' : null,
          chapter: { number: 1, nameTa: 'கடவுள் வாழ்த்து', nameEn: 'The Praise of God' },
          section: { nameTa: 'அறத்துப்பால்', nameEn: 'Virtue' }
        })
      );
    } else if (day === 3) {
      days.push(
        makeDay(day, {
          status: 'TODAY_PENDING',
          isToday: true,
          kuralNumber: 3,
          assignmentId: 'a3',
          dayNumber: 3,
          chapter: { number: 1, nameTa: 'கடவுள் வாழ்த்து', nameEn: 'The Praise of God' },
          section: { nameTa: 'அறத்துப்பால்', nameEn: 'Virtue' }
        })
      );
    } else if (day > 3) {
      days.push(makeDay(day, { status: 'FUTURE', isFuture: true }));
    } else {
      days.push(makeDay(day, {}));
    }
  }
  return {
    month: '2026-12',
    todayDate: '2026-12-03',
    timezone: 'Asia/Kolkata',
    journeyStartDate: '2026-12-01',
    journeyEnded: false,
    days,
    stats: {
      currentStreak: 3,
      longestStreak: 7,
      totalCompletedDays: 5,
      totalMissedDays: state.recovered ? 1 : 2,
      totalAssignedDays: 7,
      onTimeDaysCompleted: 5,
      lastCompletedAssignedDate: '2026-12-01',
      monthlyCompletedDays: 3,
      monthlyScheduledDays: 3,
      monthlyCompletionPercent: 100,
      overallConsistencyPercent: 71.4,
      totalCompleted: 5
    }
  };
}

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem('thirukkural.language', 'en');
  state.recovered = false;
  state.calls = [];
  state.api.mockReset();
  state.api.mockImplementation(async (url: string) => {
    if (url === '/api/notifications/unread-count') return { unreadCount: 2 };
    if (url.startsWith('/api/readings/calendar')) return calendarFixture();
    if (url === '/api/readings/complete') {
      state.recovered = true;
      return { completion: {}, streak: {} };
    }
    throw new Error(`Unexpected request: ${url}`);
  });
});

afterEach(() => cleanup());

describe('Visual reading calendar', () => {
  it('renders completed, missed, today and future states in the calendar component', () => {
    const onSelect = vi.fn();
    render(
      <I18nProvider>
        <StreakCalendar
          month="2026-12"
          todayDate="2026-12-03"
          selectedDate="2026-12-02"
          onSelectDate={onSelect}
          days={[
            {
              date: '2026-12-01',
              kuralNumber: 1,
              status: 'COMPLETED_ON_TIME',
              completedDate: '2026-12-01'
            },
            {
              date: '2026-12-02',
              kuralNumber: 2,
              status: 'MISSED',
              completedDate: null
            },
            {
              date: '2026-12-03',
              kuralNumber: 3,
              status: 'TODAY_PENDING',
              completedDate: null,
              isToday: true
            },
            {
              date: '2026-12-04',
              kuralNumber: null,
              status: 'FUTURE',
              completedDate: null,
              isFuture: true
            }
          ]}
        />
      </I18nProvider>
    );

    expect(screen.getByRole('button', { name: /Kural 1 completed on time/ })).toBeInTheDocument();
    const missed = screen.getByRole('button', { name: /Kural 2 missed/ });
    expect(missed).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(missed);
    expect(onSelect).toHaveBeenCalledWith('2026-12-02');
    expect(screen.getByRole('button', { name: /Today's Kural 3/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Future reading/ })).toBeInTheDocument();
    expect(screen.getByText('Missed')).toBeInTheDocument();
    expect(screen.getByText('Future')).toBeInTheDocument();
  });

  it('shows all consistency stats and recovers a missed reading from the selected day panel', async () => {
    await act(async () => {
      render(
        <I18nProvider>
          <Streak />
        </I18nProvider>
      );
    });

    await waitFor(() => expect(screen.getByText('Total Missed Days')).toBeInTheDocument());
    expect(screen.getByText('100%')).toBeInTheDocument();
    expect(screen.getByText('71.4%')).toBeInTheDocument();
    expect(screen.getByText('Total Completed Days')).toBeInTheDocument();
    expect(screen.getByText('Monthly Completion')).toBeInTheDocument();
    expect(screen.getByText('Overall Consistency')).toBeInTheDocument();
    // Today's detail is selected by default.
    expect(screen.getByText('Today · awaiting your reading')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: "Open Today's Kural" })).toHaveAttribute('href', '/');

    const missed = screen.getByRole('button', { name: '2026-12-02 · Kural 2 missed' });
    fireEvent.click(missed);
    expect(screen.getAllByText('Missed').length).toBeGreaterThanOrEqual(1);

    fireEvent.click(screen.getByRole('button', { name: 'Recover this reading' }));
    await waitFor(() => {
      const call = state.calls.find((c) => c.url === '/api/readings/complete');
      expect(call).toBeTruthy();
      expect(JSON.parse(String(call!.options?.body))).toEqual({ assignmentId: 'a2' });
    });
    await waitFor(() =>
      expect(
        screen.getByText('Reading recovered and recorded on its actual completion date.')
      ).toBeInTheDocument()
    );
    // Day 2 now reflects late completion with its real completion date.
    expect(screen.getByText(/Completed on:/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Recover this reading' })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: '2026-12-04 · Future reading' }));
    expect(screen.getByText('Future reading day')).toBeInTheDocument();
  });

  it('handles month navigation through the calendar endpoint', async () => {
    await act(async () => {
      render(
        <I18nProvider>
          <Streak />
        </I18nProvider>
      );
    });
    await waitFor(() => expect(screen.getByText('Selected Day')).toBeInTheDocument());
    fireEvent.click(screen.getByRole('button', { name: 'Previous month' }));
    await waitFor(() =>
      expect(state.calls.some((call) => call.url === '/api/readings/calendar?month=2026-11')).toBe(true)
    );
  });
});
