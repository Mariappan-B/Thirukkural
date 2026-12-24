import React from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import CircleDetailPage from '@/app/together/[id]/page';
import TogetherPage from '@/app/together/page';
import { ReadingCircleCard } from '@/components/oolaichuvadi/ReadingCircleCard';
import type { CircleDetail, CircleSummary, KuralItem } from '@/lib/types';

class MockEventSource {
  static instances: MockEventSource[] = [];
  url: string;
  options?: EventSourceInit;
  readyState = 0;
  onopen: ((event: Event) => void) | null = null;
  onerror: ((event: Event) => void) | null = null;
  closed = false;
  listeners = new Map<string, Set<(event: MessageEvent) => void>>();

  constructor(url: string, options?: EventSourceInit) {
    this.url = url;
    this.options = options;
    MockEventSource.instances.push(this);
  }

  addEventListener(type: string, listener: EventListenerOrEventListenerObject | null) {
    if (!listener) return;
    const handler =
      typeof listener === 'function'
        ? (listener as (event: MessageEvent) => void)
        : listener.handleEvent.bind(listener);
    if (!this.listeners.has(type)) this.listeners.set(type, new Set());
    this.listeners.get(type)!.add(handler);
  }

  removeEventListener(type: string, listener: EventListenerOrEventListenerObject | null) {
    if (!listener) return;
    const handler =
      typeof listener === 'function'
        ? (listener as (event: MessageEvent) => void)
        : listener.handleEvent.bind(listener);
    this.listeners.get(type)?.delete(handler);
  }

  close() {
    this.closed = true;
    this.readyState = 2;
  }

  open() {
    this.readyState = 1;
    this.onopen?.(new Event('open'));
  }

  emitCircle(data: unknown) {
    const event = { data: JSON.stringify(data) } as MessageEvent;
    for (const handler of Array.from(this.listeners.get('circle') ?? [])) handler(event);
  }
}

const nav = vi.hoisted(() => ({
  push: vi.fn(),
  params: { id: 'circle-1' }
}));

vi.mock('next/navigation', () => ({
  useParams: () => nav.params,
  useRouter: () => ({ push: nav.push, replace: vi.fn(), refresh: vi.fn() })
}));

const authState = vi.hoisted(() => ({
  user: null as null | { id: string; username: string; timezone: string },
  loading: false
}));

vi.mock('@/lib/auth-context', () => ({
  useAuth: () => ({
    user: authState.user,
    loading: authState.loading,
    stats: null,
    refresh: vi.fn(),
    setSessionUser: vi.fn(),
    logout: vi.fn()
  })
}));

vi.mock('@/i18n', () => {
  const t = (key: string, params?: Record<string, string | number>) => {
    if (!params) return key;
    return Object.entries(params).reduce(
      (out, [name, value]) => out.replace(`{${name}}`, String(value)),
      key
    );
  };
  const errorKey = (message: string) => message;
  const formatDate = (value: string) => value;
  return {
    useI18n: () => ({
      t,
      language: 'en' as const,
      setLanguage: vi.fn(),
      preferenceError: false,
      errorKey,
      formatDate
    }),
    languages: ['ta', 'en', 'tl'] as const,
    isLanguage: () => true
  };
});

const apiState = vi.hoisted(() => {
  class ApiError extends Error {
    status: number;
    code: string;
    constructor(status: number, code: string, message: string) {
      super(message);
      this.status = status;
      this.code = code;
    }
  }
  return {
    ApiError,
    handler: null as null | ((url: string, options?: RequestInit) => Promise<unknown>),
    calls: [] as string[]
  };
});

vi.mock('@/lib/api', () => ({
  ApiError: apiState.ApiError,
  apiFetch: async (url: string, options?: RequestInit) => {
    apiState.calls.push(url);
    if (!apiState.handler) throw new Error(`No API handler for ${url}`);
    return apiState.handler(url, options);
  }
}));

vi.mock('@/components/oolaichuvadi', async () => {
  const ReactModule = await import('react');
  const h = ReactModule.createElement;
  return {
    DailyReadingCard: (props: any) =>
      h(
        'div',
        { 'data-testid': 'daily-reading-card' },
        h('button', { type: 'button', onClick: props.onMarkAsRead }, props.actionLabel),
        props.completed ? 'Completed' : 'Pending'
      ),
    ManuscriptEmpty: (props: any) => h('div', { 'data-testid': 'empty' }, props.title),
    ManuscriptError: (props: any) => h('div', { role: 'alert' }, props.message),
    ManuscriptLoading: (props: any) => h('div', { role: 'status' }, props.label ?? 'Loading'),
    OolaichuvadiPage: (props: any) =>
      h('div', null, h('h1', null, props.title), props.action, props.children),
    PalmLeafCard: (props: any) =>
      h('section', { 'data-testid': props.variant ?? 'card' }, props.children),
    ReadingCircleCard: (props: any) =>
      h(
        'div',
        { 'data-testid': 'circle-card' },
        `${props.circle.name}:${props.circle.role}:${props.circle.memberCount}`
      ),
    ReadingProgress: () => h('div', { role: 'progressbar' }),
    SignInPrompt: () => h('div', null, 'SignInPrompt'),
    VoiceRoom: () => h('div', { 'data-testid': 'voice-room' })
  };
});

const mari = { id: 'user-mari', username: 'mari', timezone: 'Asia/Kolkata' };
const test1 = { id: 'user-test1', username: 'test1', timezone: 'Asia/Kolkata' };

const kural: KuralItem = {
  number: 1,
  line1Ta: 'அகர முதல எழுத்தெல்லாம் ஆதி',
  line2Ta: 'பகவன் முதற்றே உலகு.',
  contentStatus: 'PARTIAL',
  sourceUrl: 'https://example.test/kural-1',
  rightsVerified: false,
  section: { id: 1, code: 'VIRTUE', nameTa: 'அறத்துப்பால்', nameEn: 'Virtue' },
  chapter: { number: 1, nameTa: 'கடவுள் வாழ்த்து', nameEn: 'The Praise of God' },
  explanations: [],
  prevKural: null,
  nextKural: 2
};

function makeCircleDetail(role: 'OWNER' | 'MEMBER'): CircleDetail {
  const isOwner = role === 'OWNER';
  const currentUser = isOwner ? mari : test1;
  return {
    id: 'circle-1',
    name: 'Vaasippoma',
    description: 'Shared morning reading',
    ownerId: mari.id,
    myRole: role,
    startDate: '2026-12-01',
    createdAt: '2026-12-01T04:00:00.000Z',
    timezone: 'Asia/Kolkata',
    todayDate: '2026-12-01',
    maxMembers: 10,
    activeMemberCount: 2,
    currentDayNumber: 1,
    journeyEnded: false,
    journeyCompleted: false,
    myTotalCompleted: 0,
    currentAssignment: {
      id: 'assignment-1',
      dayNumber: 1,
      assignedDate: '2026-12-01',
      kural,
      eligibleForMe: true,
      myCompleted: false,
      myCompletedAt: null
    },
    todayProgress: {
      completedCount: 1,
      eligibleCount: 3,
      members: [
        {
          userId: mari.id,
          username: 'mari',
          completed: false,
          completedAt: null,
          isCurrentUser: isOwner
        },
        {
          userId: test1.id,
          username: 'test1',
          completed: true,
          completedAt: '2026-12-01T04:15:00.000Z',
          isCurrentUser: !isOwner
        },
        {
          userId: 'removed-user',
          username: 'removed-user',
          completed: true,
          completedAt: '2026-12-01T04:20:00.000Z',
          isCurrentUser: false
        }
      ]
    },
    streak: {
      currentStreak: 0,
      longestStreak: 0,
      totalPerfectDays: 0,
      lastCompletedAssignedDate: null
    },
    myPending: [],
    aggregatePending: [],
    members: [
      {
        userId: mari.id,
        username: 'mari',
        role: 'OWNER',
        joinedAt: '2026-12-01T04:00:00.000Z',
        isCurrentUser: isOwner
      },
      {
        userId: test1.id,
        username: 'test1',
        role: 'MEMBER',
        joinedAt: '2026-12-01T04:05:00.000Z',
        isCurrentUser: !isOwner
      }
    ]
  };
}

function makeSummary(memberCount: number): CircleSummary {
  return {
    id: 'circle-1',
    name: 'Vaasippoma',
    description: null,
    role: 'OWNER',
    startDate: '2026-12-01',
    createdAt: '2026-12-01T04:00:00.000Z',
    timezone: 'Asia/Kolkata',
    memberCount,
    maxMembers: 10,
    currentDayNumber: 1,
    currentKuralNumber: 1,
    journeyEnded: false,
    todayProgress: { completedCount: 1, eligibleCount: memberCount, myCompleted: false },
    streak: {
      currentStreak: 0,
      longestStreak: 0,
      totalPerfectDays: 0,
      lastCompletedAssignedDate: null
    },
    myCompletedTotal: 0
  };
}

function defaultHandler(detailFactory: () => CircleDetail) {
  return async (url: string) => {
    if (url === '/api/circles/circle-1') return { circle: detailFactory() };
    if (url === '/api/circles/circle-1/history') return { items: [] };
    if (url === '/api/circles/circle-1/invitations') {
      return {
        items: [
          {
            id: 'invite-1',
            codeHint: 'ABCD-****-****-WXYZ',
            expiresAt: '2026-12-08T04:00:00.000Z',
            maxUses: 10,
            useCount: 1,
            revokedAt: null,
            isExpired: false,
            createdAt: '2026-12-01T04:00:00.000Z'
          }
        ]
      };
    }
    throw new Error(`Unexpected request: ${url}`);
  };
}

beforeEach(() => {
  authState.user = null;
  authState.loading = false;
  apiState.handler = null;
  apiState.calls = [];
  nav.push.mockClear();
  MockEventSource.instances = [];
  vi.stubGlobal('EventSource', MockEventSource);
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe('Reading circles UI — roles, active member list, and owner-only controls', () => {
  it('shows the viewer role and active member count on circle cards for each account', () => {
    const base: CircleSummary = {
      id: 'circle-1',
      name: 'Vaasippoma',
      description: null,
      role: 'OWNER',
      startDate: '2026-12-01',
      createdAt: '2026-12-01T04:00:00.000Z',
      timezone: 'Asia/Kolkata',
      memberCount: 2,
      maxMembers: 10,
      currentDayNumber: 1,
      currentKuralNumber: 1,
      journeyEnded: false,
      todayProgress: { completedCount: 1, eligibleCount: 2, myCompleted: false },
      streak: {
        currentStreak: 0,
        longestStreak: 0,
        totalPerfectDays: 0,
        lastCompletedAssignedDate: null
      },
      myCompletedTotal: 0
    };

    const { rerender } = render(<ReadingCircleCard circle={base} />);
    expect(screen.getByText('Owner')).toBeInTheDocument();
    expect(screen.getByText(/2 \/ 10/)).toBeInTheDocument();

    rerender(<ReadingCircleCard circle={{ ...base, role: 'MEMBER' }} />);
    expect(screen.getByText('Member')).toBeInTheDocument();
    expect(screen.queryByText('Owner')).not.toBeInTheDocument();
  });

  it('renders member view from active circle.members with current-user marker and no owner controls', async () => {
    authState.user = test1;
    apiState.handler = defaultHandler(() => makeCircleDetail('MEMBER'));

    render(<CircleDetailPage />);

    await waitFor(() => expect(screen.getByRole('heading', { name: 'Vaasippoma' })).toBeInTheDocument());
    const members = screen.getAllByRole('listitem');
    expect(members).toHaveLength(2);
    expect(members[0].textContent).toContain('mari');
    expect(members[0].textContent).toContain('Owner');
    expect(members[0].textContent).not.toContain('(you)');
    expect(members[1].textContent).toContain('test1');
    expect(members[1].textContent).toContain('(you)');
    expect(members[1].textContent).toContain('Member');
    // A departed member preserved in today's historical snapshot must not be shown as active.
    expect(screen.queryByText(/removed-user/)).not.toBeInTheDocument();

    expect(screen.getByRole('button', { name: 'Leave Circle' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Delete Reading Circle' })).not.toBeInTheDocument();
    expect(screen.queryByText('Private Invitations')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Remove / })).not.toBeInTheDocument();
    expect(apiState.calls.some((url) => url.endsWith('/invitations'))).toBe(false);
  });

  it('renders owner view with owner-only invitation, remove-member, and delete controls', async () => {
    authState.user = mari;
    apiState.handler = defaultHandler(() => makeCircleDetail('OWNER'));

    render(<CircleDetailPage />);

    await waitFor(() => expect(screen.getByRole('heading', { name: 'Vaasippoma' })).toBeInTheDocument());
    const members = screen.getAllByRole('listitem').slice(0, 2);
    expect(members[0].textContent).toContain('mari');
    expect(members[0].textContent).toContain('(you)');
    expect(members[0].textContent).toContain('Owner');
    expect(members[1].textContent).toContain('test1');
    expect(members[1].textContent).not.toContain('(you)');
    expect(members[1].textContent).toContain('Member');

    expect(screen.getByRole('button', { name: 'Delete Reading Circle' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Leave Circle' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Remove test1' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Remove mari' })).not.toBeInTheDocument();
    expect(screen.getByText('Private Invitations')).toBeInTheDocument();
    expect(screen.queryByText(/removed-user/)).not.toBeInTheDocument();
    await waitFor(() =>
      expect(apiState.calls.filter((url) => url.endsWith('/invitations'))).toHaveLength(1)
    );
  });

  it('clears the previous account owner view immediately when the authenticated user changes', async () => {
    authState.user = mari;
    apiState.handler = defaultHandler(() => makeCircleDetail('OWNER'));

    const { rerender } = render(<CircleDetailPage />);
    await waitFor(() => expect(screen.getByRole('button', { name: 'Delete Reading Circle' })).toBeInTheDocument());

    let resolveMemberDetail: ((value: unknown) => void) | null = null;
    const pendingMemberDetail = new Promise((resolve) => {
      resolveMemberDetail = resolve;
    });
    apiState.handler = async (url: string) => {
      if (url === '/api/circles/circle-1') return pendingMemberDetail;
      if (url === '/api/circles/circle-1/history') return { items: [] };
      if (url === '/api/circles/circle-1/invitations') return { items: [] };
      throw new Error(`Unexpected request: ${url}`);
    };

    authState.user = test1;
    rerender(<CircleDetailPage />);

    // Before the member request resolves, stale owner controls and member data are gone.
    expect(screen.queryByRole('button', { name: 'Delete Reading Circle' })).not.toBeInTheDocument();
    expect(screen.queryByText('Private Invitations')).not.toBeInTheDocument();
    expect(screen.queryByText('mari')).not.toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Loading circle manuscript…');

    await act(async () => {
      resolveMemberDetail!({ circle: makeCircleDetail('MEMBER') });
      await Promise.resolve();
    });

    await waitFor(() => expect(screen.getByRole('button', { name: 'Leave Circle' })).toBeInTheDocument());
    expect(screen.queryByRole('button', { name: 'Delete Reading Circle' })).not.toBeInTheDocument();
    expect(screen.queryByText('Private Invitations')).not.toBeInTheDocument();
    expect(apiState.calls.filter((url) => url.endsWith('/invitations'))).toHaveLength(1);
  });
});

describe('Reading circles live synchronization UI', () => {
  const liveEvent = (id: string, circleId = 'circle-1') => ({
    id,
    type: 'membership.changed',
    circleId,
    occurredAt: '2026-12-01T04:05:00.000Z'
  });

  it('auto-refreshes the circle list, preserves form inputs, and survives failed background refreshes', async () => {
    authState.user = mari;
    let memberCount = 1;
    apiState.handler = async (url: string) => {
      if (url === '/api/circles') return { items: [makeSummary(memberCount)] };
      throw new Error(`Unexpected request: ${url}`);
    };

    const { unmount } = render(<TogetherPage />);
    await waitFor(() => expect(screen.getByText('Vaasippoma:OWNER:1')).toBeInTheDocument());
    expect(MockEventSource.instances).toHaveLength(1);
    const stream = MockEventSource.instances[0]!;
    expect(stream.url).toBe('/api/circles/events');
    expect(stream.options).toEqual({ withCredentials: true });

    act(() => stream.open());
    const nameInput = screen.getByLabelText('Circle Name');
    const codeInput = screen.getByLabelText('Private Invitation Code');
    fireEvent.change(nameInput, { target: { value: 'Draft Circle' } });
    fireEvent.change(codeInput, { target: { value: 'ABCD-EFGH-IJKL-MNOP' } });

    memberCount = 2;
    act(() => stream.emitCircle(liveEvent('event-1')));
    await waitFor(
      () => expect(screen.getByText('Vaasippoma:OWNER:2')).toBeInTheDocument(),
      { timeout: 2000 }
    );
    expect(nameInput).toHaveValue('Draft Circle');
    expect(codeInput).toHaveValue('ABCD-EFGH-IJKL-MNOP');

    // A transient background failure keeps existing cards and draft inputs intact.
    const callsBeforeFailure = apiState.calls.length;
    apiState.handler = async (url: string) => {
      if (url === '/api/circles') {
        throw new apiState.ApiError(500, 'SERVER_ERROR', 'Temporary outage');
      }
      throw new Error(`Unexpected request: ${url}`);
    };
    act(() => stream.emitCircle(liveEvent('event-2')));
    await waitFor(
      () => expect(apiState.calls.length).toBeGreaterThan(callsBeforeFailure),
      { timeout: 2000 }
    );
    await new Promise((resolve) => setTimeout(resolve, 30));
    expect(screen.getByText('Vaasippoma:OWNER:2')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(nameInput).toHaveValue('Draft Circle');
    expect(codeInput).toHaveValue('ABCD-EFGH-IJKL-MNOP');

    unmount();
    expect(stream.closed).toBe(true);
  });

  it('ignores a stale background response that resolves after a newer one', async () => {
    authState.user = mari;
    const pending: Array<(value: unknown) => void> = [];
    apiState.handler = (url: string) => {
      if (url !== '/api/circles') throw new Error(`Unexpected request: ${url}`);
      if (apiState.calls.filter((call) => call === '/api/circles').length === 1) {
        return Promise.resolve({ items: [makeSummary(1)] });
      }
      return new Promise((resolve) => {
        pending.push(resolve);
      });
    };

    render(<TogetherPage />);
    await waitFor(() => expect(screen.getByText('Vaasippoma:OWNER:1')).toBeInTheDocument());
    const stream = MockEventSource.instances[0]!;
    act(() => stream.open());

    act(() => stream.emitCircle(liveEvent('event-old')));
    await waitFor(() => expect(pending).toHaveLength(1), { timeout: 2000 });

    act(() => stream.emitCircle(liveEvent('event-new')));
    await waitFor(() => expect(pending).toHaveLength(2), { timeout: 2000 });

    act(() => pending[1]!({ items: [makeSummary(3)] }));
    await waitFor(() => expect(screen.getByText('Vaasippoma:OWNER:3')).toBeInTheDocument());

    act(() => pending[0]!({ items: [makeSummary(2)] }));
    await new Promise((resolve) => setTimeout(resolve, 30));
    expect(screen.getByText('Vaasippoma:OWNER:3')).toBeInTheDocument();
    expect(screen.queryByText('Vaasippoma:OWNER:2')).not.toBeInTheDocument();
  });

  it('auto-refreshes circle detail, preserves owner inputs, and handles transient vs access-loss refreshes', async () => {
    authState.user = mari;
    const makeDetail = (count: number): CircleDetail => {
      const base = makeCircleDetail('OWNER');
      return {
        ...base,
        name: count === 1 ? 'Vaasippoma' : 'Vaasippoma Live',
        activeMemberCount: count,
        members: count === 1 ? base.members.slice(0, 1) : base.members
      };
    };
    let memberCount = 1;
    apiState.handler = async (url: string) => {
      if (url === '/api/circles/circle-1') return { circle: makeDetail(memberCount) };
      if (url === '/api/circles/circle-1/history') return { items: [] };
      if (url === '/api/circles/circle-1/invitations') return { items: [] };
      throw new Error(`Unexpected request: ${url}`);
    };

    const { unmount } = render(<CircleDetailPage />);
    await waitFor(() =>
      expect(screen.getByRole('heading', { name: 'Vaasippoma' })).toBeInTheDocument()
    );
    expect(screen.getByRole('heading', { name: /Members \(1 \/ 10\)/ })).toBeInTheDocument();

    const stream = MockEventSource.instances[0]!;
    expect(stream.url).toBe('/api/circles/events');
    act(() => stream.open());
    const notifyInput = screen.getByLabelText(/Notify a reader \(optional\)/);
    fireEvent.change(notifyInput, { target: { value: 'test1' } });

    memberCount = 2;
    act(() => stream.emitCircle(liveEvent('event-detail-1')));
    await waitFor(
      () => expect(screen.getByRole('heading', { name: 'Vaasippoma Live' })).toBeInTheDocument(),
      { timeout: 2000 }
    );
    expect(screen.getByRole('heading', { name: /Members \(2 \/ 10\)/ })).toBeInTheDocument();
    expect(screen.getAllByRole('listitem').some((item) => item.textContent?.includes('test1'))).toBe(true);
    expect(notifyInput).toHaveValue('test1');
    expect(screen.getByRole('button', { name: 'Delete Reading Circle' })).toBeInTheDocument();
    expect(apiState.calls.filter((url) => url.endsWith('/invitations')).length).toBeGreaterThanOrEqual(2);

    // A transient refresh failure must not blank the current circle or owner form.
    const callsBeforeFailure = apiState.calls.length;
    apiState.handler = async (url: string) => {
      if (
        url === '/api/circles/circle-1' ||
        url === '/api/circles/circle-1/history' ||
        url === '/api/circles/circle-1/invitations'
      ) {
        throw new apiState.ApiError(503, 'SERVICE_UNAVAILABLE', 'Temporary outage');
      }
      throw new Error(`Unexpected request: ${url}`);
    };
    act(() => stream.emitCircle(liveEvent('event-detail-2')));
    await waitFor(
      () => expect(apiState.calls.length).toBeGreaterThan(callsBeforeFailure),
      { timeout: 2000 }
    );
    await new Promise((resolve) => setTimeout(resolve, 30));
    expect(screen.getByRole('heading', { name: 'Vaasippoma Live' })).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(notifyInput).toHaveValue('test1');
    expect(screen.getByRole('button', { name: 'Delete Reading Circle' })).toBeInTheDocument();

    // Losing membership clears stale private-circle data and owner-only controls.
    apiState.handler = async () => {
      throw new apiState.ApiError(
        403,
        'NOT_CIRCLE_MEMBER',
        'You do not have access to this private reading circle.'
      );
    };
    act(() => stream.emitCircle(liveEvent('event-detail-3')));
    await waitFor(
      () =>
        expect(screen.getByRole('alert')).toHaveTextContent(
          'You do not have access to this private reading circle.'
        ),
      { timeout: 2000 }
    );
    expect(screen.queryByText('Private Invitations')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Delete Reading Circle' })).not.toBeInTheDocument();

    unmount();
    expect(stream.closed).toBe(true);
  });

  it('ignores stale create and join mutation responses after switching accounts', async () => {
    authState.user = mari;
    nav.params = { id: 'circle-1' };
    const createReq = deferred<{ circle: { id: string } }>();
    const joinReq = deferred<{ circle: { id: string } }>();
    apiState.handler = (url, options) => {
      const method = options?.method ?? 'GET';
      if (url === '/api/circles' && method === 'GET') return Promise.resolve({ items: [] });
      if (url === '/api/circles' && method === 'POST') return createReq.promise;
      if (url === '/api/circles/join' && method === 'POST') return joinReq.promise;
      throw new Error(`Unexpected request: ${method} ${url}`);
    };

    const { rerender } = render(<TogetherPage />);
    await waitFor(() => expect(screen.getByText('No reading circles yet')).toBeInTheDocument());

    fireEvent.change(screen.getByLabelText('Circle Name'), { target: { value: 'Mari Draft' } });
    fireEvent.submit(screen.getByLabelText('Circle Name').closest('form')!);
    fireEvent.change(screen.getByLabelText('Private Invitation Code'), {
      target: { value: 'ABCD-EFGH-IJKL-MNOP' }
    });
    fireEvent.submit(screen.getByLabelText('Private Invitation Code').closest('form')!);
    await waitFor(() => {
      expect(apiState.calls.filter((url) => url === '/api/circles')).toHaveLength(2);
      expect(apiState.calls.filter((url) => url === '/api/circles/join')).toHaveLength(1);
    });

    // Switch to another account while both mutations are still in flight.
    authState.user = test1;
    rerender(<TogetherPage />);
    await waitFor(() =>
      expect(apiState.calls.filter((url) => url === '/api/circles')).toHaveLength(3)
    );
    // The new account's forms must not inherit the previous account's submitting state.
    expect(screen.getByRole('button', { name: 'Create Private Circle' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Join Circle' })).toBeEnabled();
    fireEvent.change(screen.getByLabelText('Circle Name'), { target: { value: 'Test1 Draft' } });
    fireEvent.change(screen.getByLabelText('Private Invitation Code'), {
      target: { value: 'TEST1-CODE' }
    });

    await act(async () => {
      createReq.resolve({ circle: { id: 'mari-circle' } });
      joinReq.reject(
        new apiState.ApiError(404, 'INVALID_INVITATION', 'This invitation code is invalid or has been revoked.')
      );
      await Promise.resolve();
      await Promise.resolve();
    });
    await new Promise((resolve) => setTimeout(resolve, 20));

    expect(nav.push).not.toHaveBeenCalled();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.getByLabelText('Circle Name')).toHaveValue('Test1 Draft');
    expect(screen.getByLabelText('Private Invitation Code')).toHaveValue('TEST1-CODE');
    expect(screen.getByRole('button', { name: 'Create Private Circle' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Join Circle' })).toBeEnabled();
  });

  it('ignores a stale invitation response after switching accounts and never exposes the code', async () => {
    authState.user = mari;
    nav.params = { id: 'circle-1' };
    const inviteReq = deferred<{ invitation: { inviteCode: string } }>();
    apiState.handler = (url, options) => {
      const method = options?.method ?? 'GET';
      const role = authState.user?.id === mari.id ? 'OWNER' : 'MEMBER';
      if (url === '/api/circles/circle-1' && method === 'GET') {
        return Promise.resolve({ circle: makeCircleDetail(role) });
      }
      if (url === '/api/circles/circle-1/history' && method === 'GET') {
        return Promise.resolve({ items: [] });
      }
      if (url === '/api/circles/circle-1/invitations' && method === 'GET') {
        return Promise.resolve({ items: [] });
      }
      if (url === '/api/circles/circle-1/invitations' && method === 'POST') {
        return inviteReq.promise;
      }
      throw new Error(`Unexpected request: ${method} ${url}`);
    };

    const { rerender } = render(<CircleDetailPage />);
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Generate Invite Code' })).toBeInTheDocument()
    );
    fireEvent.click(screen.getByRole('button', { name: 'Generate Invite Code' }));
    await waitFor(() =>
      expect(
        apiState.calls.filter((url) => url === '/api/circles/circle-1/invitations')
      ).toHaveLength(2)
    );

    authState.user = test1;
    rerender(<CircleDetailPage />);
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Leave Circle' })).toBeInTheDocument()
    );
    const callsBeforeResolve = apiState.calls.length;

    await act(async () => {
      inviteReq.resolve({ invitation: { inviteCode: 'SECRET-INVITE-CODE' } });
      await Promise.resolve();
      await Promise.resolve();
    });
    await new Promise((resolve) => setTimeout(resolve, 20));

    expect(screen.queryByText('SECRET-INVITE-CODE')).not.toBeInTheDocument();
    expect(screen.queryByText('Private Invitations')).not.toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(apiState.calls.length).toBe(callsBeforeResolve);
    expect(screen.getByRole('button', { name: 'Leave Circle' })).toBeInTheDocument();
  });

  it('ignores a stale delete mutation response after navigating to another circle', async () => {
    authState.user = mari;
    nav.params = { id: 'circle-1' };
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    const deleteReq = deferred<{ ok: boolean }>();
    const firstDetail = makeCircleDetail('OWNER');
    const secondDetail: CircleDetail = {
      ...makeCircleDetail('OWNER'),
      id: 'circle-2',
      name: 'Second Circle'
    };
    apiState.handler = (url, options) => {
      const method = options?.method ?? 'GET';
      if (url === '/api/circles/circle-1' && method === 'GET') {
        return Promise.resolve({ circle: firstDetail });
      }
      if (url === '/api/circles/circle-1/history') return Promise.resolve({ items: [] });
      if (url === '/api/circles/circle-1/invitations') return Promise.resolve({ items: [] });
      if (url === '/api/circles/circle-1' && method === 'DELETE') return deleteReq.promise;
      if (url === '/api/circles/circle-2' && method === 'GET') {
        return Promise.resolve({ circle: secondDetail });
      }
      if (url === '/api/circles/circle-2/history') return Promise.resolve({ items: [] });
      if (url === '/api/circles/circle-2/invitations') return Promise.resolve({ items: [] });
      throw new Error(`Unexpected request: ${method} ${url}`);
    };

    const { rerender } = render(<CircleDetailPage />);
    await waitFor(() =>
      expect(screen.getByRole('heading', { name: 'Vaasippoma' })).toBeInTheDocument()
    );
    fireEvent.click(screen.getByRole('button', { name: 'Delete Reading Circle' }));
    await waitFor(() =>
      expect(apiState.calls.filter((url) => url === '/api/circles/circle-1')).toHaveLength(2)
    );

    nav.params = { id: 'circle-2' };
    rerender(<CircleDetailPage />);
    await waitFor(() =>
      expect(screen.getByRole('heading', { name: 'Second Circle' })).toBeInTheDocument()
    );
    const callsBeforeResolve = apiState.calls.length;

    await act(async () => {
      deleteReq.resolve({ ok: true });
      await Promise.resolve();
      await Promise.resolve();
    });
    await new Promise((resolve) => setTimeout(resolve, 20));

    expect(nav.push).not.toHaveBeenCalled();
    expect(apiState.calls.length).toBe(callsBeforeResolve);
    expect(screen.getByRole('heading', { name: 'Second Circle' })).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});
