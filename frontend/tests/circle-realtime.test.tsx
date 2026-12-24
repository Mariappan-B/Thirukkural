import React from 'react';
import { act, cleanup, render, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useCircleRealtime, type CircleRealtimeEvent } from '@/lib/circle-realtime';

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

  fail() {
    this.onerror?.(new Event('error'));
  }

  emitCircle(data: CircleRealtimeEvent | string) {
    const payload = typeof data === 'string' ? data : JSON.stringify(data);
    const event = { data: payload } as MessageEvent;
    for (const handler of Array.from(this.listeners.get('circle') ?? [])) handler(event);
  }
}

const mariId = 'user-mari';
const test1Id = 'user-test1';

function event(overrides: Partial<CircleRealtimeEvent> = {}): CircleRealtimeEvent {
  return {
    id: 'event-1',
    type: 'membership.changed',
    circleId: 'circle-1',
    occurredAt: '2026-12-01T04:00:00.000Z',
    ...overrides
  };
}

function Harness({
  userId,
  circleId = null,
  onSync,
  options = {}
}: {
  userId: string | null;
  circleId?: string | null;
  onSync: () => void;
  options?: Partial<{
    eventDebounceMs: number;
    focusThrottleMs: number;
    fallbackPollMs: number;
    connectedPollMs: number;
    reconnectBaseMs: number;
    reconnectMaxMs: number;
  }>;
}) {
  useCircleRealtime({
    userId,
    circleId,
    onSync,
    eventDebounceMs: 5,
    focusThrottleMs: 20,
    fallbackPollMs: 60_000,
    connectedPollMs: 60_000,
    reconnectBaseMs: 20,
    reconnectMaxMs: 80,
    ...options
  });
  return null;
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

beforeEach(() => {
  MockEventSource.instances = [];
  vi.stubGlobal('EventSource', MockEventSource);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('useCircleRealtime', () => {
  it('opens an authenticated stream, refreshes on matching events, and ignores other circles or malformed data', async () => {
    const onSync = vi.fn();
    const { rerender, unmount } = render(
      <Harness userId={mariId} circleId="circle-1" onSync={onSync} />
    );

    expect(MockEventSource.instances).toHaveLength(1);
    const first = MockEventSource.instances[0]!;
    expect(first.url).toBe('/api/circles/events');
    expect(first.options).toEqual({ withCredentials: true });

    act(() => first.open());

    act(() => first.emitCircle(event()));
    await waitFor(() => expect(onSync).toHaveBeenCalledTimes(1));

    // A circle-specific page ignores events for other circles and malformed frames.
    act(() => {
      first.emitCircle(event({ id: 'event-other', circleId: 'circle-other' }));
      first.emitCircle('{not-json');
      first.emitCircle(event({ id: 'event-invalid', type: 'unknown.type' as any }));
    });
    await sleep(25);
    expect(onSync).toHaveBeenCalledTimes(1);

    // Burst events are coalesced into one refresh.
    act(() => {
      first.emitCircle(event({ id: 'event-2', type: 'progress.changed' }));
      first.emitCircle(event({ id: 'event-3', type: 'membership.changed' }));
    });
    await waitFor(() => expect(onSync).toHaveBeenCalledTimes(2));
    await sleep(25);
    expect(onSync).toHaveBeenCalledTimes(2);

    // Switching accounts closes the previous stream before opening a new one.
    rerender(<Harness userId={test1Id} circleId="circle-1" onSync={onSync} />);
    expect(first.closed).toBe(true);
    expect(MockEventSource.instances).toHaveLength(2);
    const second = MockEventSource.instances[1]!;
    expect(second.closed).toBe(false);

    // Unmount cleanup closes the stream and suppresses late events/focus refresh.
    unmount();
    expect(second.closed).toBe(true);
    act(() => {
      second.emitCircle(event({ id: 'event-late' }));
      window.dispatchEvent(new Event('focus'));
    });
    await sleep(25);
    expect(onSync).toHaveBeenCalledTimes(2);
  });

  it('does not open a stream without an authenticated user and closes it on logout', async () => {
    const onSync = vi.fn();
    const { rerender } = render(<Harness userId={null} onSync={onSync} />);
    expect(MockEventSource.instances).toHaveLength(0);

    rerender(<Harness userId={mariId} onSync={onSync} />);
    expect(MockEventSource.instances).toHaveLength(1);
    const stream = MockEventSource.instances[0]!;

    rerender(<Harness userId={null} onSync={onSync} />);
    expect(stream.closed).toBe(true);

    act(() => window.dispatchEvent(new Event('focus')));
    await sleep(25);
    expect(onSync).not.toHaveBeenCalled();
  });

  it('reconnects with backoff after a stream failure and catches up on reconnect', async () => {
    const onSync = vi.fn();
    render(
      <Harness
        userId={mariId}
        onSync={onSync}
        options={{ reconnectBaseMs: 15, reconnectMaxMs: 30 }}
      />
    );
    const first = MockEventSource.instances[0]!;
    act(() => first.fail());
    expect(first.closed).toBe(true);

    await waitFor(() => expect(MockEventSource.instances).toHaveLength(2));
    const second = MockEventSource.instances[1]!;
    expect(second.closed).toBe(false);

    act(() => second.open());
    await waitFor(() => expect(onSync).toHaveBeenCalledTimes(1));

    // Opening again without a new error does not trigger another catch-up refresh.
    act(() => second.open());
    await sleep(20);
    expect(onSync).toHaveBeenCalledTimes(1);
  });

  it('refreshes on focus/visibility, defers hidden events, and coalesces duplicate focus signals', async () => {
    const onSync = vi.fn();
    const originalVisibility = Object.getOwnPropertyDescriptor(document, 'visibilityState');
    let visibility: DocumentVisibilityState = 'visible';
    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      get: () => visibility
    });

    try {
      const { unmount } = render(
        <Harness
          userId={mariId}
          onSync={onSync}
          options={{ focusThrottleMs: 30, eventDebounceMs: 5 }}
        />
      );
      const stream = MockEventSource.instances[0]!;
      act(() => stream.open());

      act(() => {
        window.dispatchEvent(new Event('focus'));
        document.dispatchEvent(new Event('visibilitychange'));
      });
      expect(onSync).toHaveBeenCalledTimes(1);

      await sleep(40);
      visibility = 'hidden';
      act(() => document.dispatchEvent(new Event('visibilitychange')));
      act(() => stream.emitCircle(event({ id: 'event-hidden', type: 'progress.changed' })));
      await sleep(20);
      expect(onSync).toHaveBeenCalledTimes(1);

      visibility = 'visible';
      act(() => document.dispatchEvent(new Event('visibilitychange')));
      await waitFor(() => expect(onSync).toHaveBeenCalledTimes(2));

      unmount();
    } finally {
      if (originalVisibility) {
        Object.defineProperty(document, 'visibilityState', originalVisibility);
      } else {
        delete (document as unknown as { visibilityState?: DocumentVisibilityState }).visibilityState;
      }
    }
  });

  it('polls while disconnected and cancels polling and reconnect timers on unmount', async () => {
    const onSync = vi.fn();
    const { unmount } = render(
      <Harness
        userId={mariId}
        onSync={onSync}
        options={{
          fallbackPollMs: 15,
          connectedPollMs: 60_000,
          reconnectBaseMs: 12,
          reconnectMaxMs: 12,
          focusThrottleMs: 1
        }}
      />
    );
    const first = MockEventSource.instances[0]!;
    act(() => first.fail());

    await waitFor(() => expect(onSync.mock.calls.length).toBeGreaterThanOrEqual(1));
    await waitFor(() => expect(MockEventSource.instances.length).toBeGreaterThanOrEqual(2));
    const second = MockEventSource.instances[1]!;

    // Once reconnected, catch-up runs and the short fallback poll stops.
    act(() => second.open());
    expect(onSync.mock.calls.length).toBeGreaterThanOrEqual(1);
    await sleep(15);
    const settledCalls = onSync.mock.calls.length;
    await sleep(50);
    expect(onSync.mock.calls.length).toBe(settledCalls);

    unmount();
    const instancesAtUnmount = MockEventSource.instances.length;
    const callsAtUnmount = onSync.mock.calls.length;
    await sleep(50);
    expect(MockEventSource.instances.length).toBe(instancesAtUnmount);
    expect(onSync.mock.calls.length).toBe(callsAtUnmount);
    expect(second.closed).toBe(true);
  });

  it('closes the stream and cancels pending reconnects while offline, then reconnects and syncs on online', async () => {
    const onSync = vi.fn();
    const { unmount } = render(
      <Harness
        userId={mariId}
        onSync={onSync}
        options={{ reconnectBaseMs: 25, reconnectMaxMs: 25 }}
      />
    );
    const first = MockEventSource.instances[0]!;
    act(() => first.open());

    // A failure schedules reconnect; going offline before it fires must cancel it.
    act(() => first.fail());
    expect(first.closed).toBe(true);
    act(() => window.dispatchEvent(new Event('offline')));
    await sleep(60);
    expect(MockEventSource.instances).toHaveLength(1);

    // Connectivity returning reconnects immediately and triggers a catch-up sync.
    act(() => window.dispatchEvent(new Event('online')));
    expect(MockEventSource.instances).toHaveLength(2);
    const second = MockEventSource.instances[1]!;
    expect(second.closed).toBe(false);
    await waitFor(() => expect(onSync).toHaveBeenCalledTimes(1));

    // Opening the new stream after the online sync does not duplicate the refresh.
    act(() => second.open());
    await sleep(20);
    expect(onSync).toHaveBeenCalledTimes(1);

    // Going offline while connected closes the active stream too.
    act(() => window.dispatchEvent(new Event('offline')));
    expect(second.closed).toBe(true);
    unmount();
  });
});
