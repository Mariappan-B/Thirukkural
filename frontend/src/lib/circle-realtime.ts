'use client';

import { useEffect, useRef } from 'react';

export type CircleRealtimeEventType =
  | 'circle.updated'
  | 'circle.deleted'
  | 'membership.changed'
  | 'invitation.changed'
  | 'progress.changed';

export interface CircleRealtimeEvent {
  id: string;
  type: CircleRealtimeEventType;
  circleId: string;
  occurredAt: string;
}

export interface CircleRealtimeOptions {
  /** Authenticated user ID. Null/undefined closes the stream (logged out). */
  userId: string | null;
  /** When set, only events for this circle trigger a refresh. */
  circleId?: string | null;
  /** Called whenever remote changes should be re-fetched. May be async; failures are ignored. */
  onSync: () => void | Promise<void>;
  eventDebounceMs?: number;
  focusThrottleMs?: number;
  fallbackPollMs?: number;
  connectedPollMs?: number;
  reconnectBaseMs?: number;
  reconnectMaxMs?: number;
}

const VALID_EVENT_TYPES = new Set<CircleRealtimeEventType>([
  'circle.updated',
  'circle.deleted',
  'membership.changed',
  'invitation.changed',
  'progress.changed'
]);

const API_BASE = process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, '') || '';
const EVENTS_URL = `${API_BASE}/api/circles/events`;

const DEFAULT_EVENT_DEBOUNCE_MS = 250;
const DEFAULT_FOCUS_THROTTLE_MS = 1500;
const DEFAULT_FALLBACK_POLL_MS = 30_000;
// The backend event bus is process-local. While connected we still perform a
// short safety poll so changes published by another backend replica (or events
// missed across a reconnect) appear within 30 seconds instead of waiting for a
// focus/visibility refresh.
const DEFAULT_CONNECTED_POLL_MS = 30_000;
const DEFAULT_RECONNECT_BASE_MS = 2000;
const DEFAULT_RECONNECT_MAX_MS = 60_000;

function parseCircleEvent(raw: unknown): CircleRealtimeEvent | null {
  if (typeof raw !== 'string') return null;
  try {
    const data = JSON.parse(raw) as Partial<CircleRealtimeEvent>;
    if (!data || typeof data !== 'object') return null;
    if (
      typeof data.id !== 'string' ||
      typeof data.circleId !== 'string' ||
      typeof data.occurredAt !== 'string' ||
      typeof data.type !== 'string' ||
      !VALID_EVENT_TYPES.has(data.type as CircleRealtimeEventType)
    ) {
      return null;
    }
    return {
      id: data.id,
      circleId: data.circleId,
      occurredAt: data.occurredAt,
      type: data.type as CircleRealtimeEventType
    };
  } catch {
    return null;
  }
}

/**
 * Keeps Reading Circles data in sync across tabs, browser profiles, and devices.
 *
 * Primary transport is an authenticated Server-Sent Events stream. While the
 * stream is open the hook performs a short safety refresh (and immediate
 * refreshes on window focus/visibility); this also catches changes made on
 * another backend instance because the server-side event bus is process-local.
 * If the stream is unavailable it falls back to visible-tab polling with
 * exponential reconnect backoff.
 *
 * The hook only signals that a refresh is needed; pages fetch through the
 * normal authenticated API and keep their own stale-response guards.
 */
export function useCircleRealtime({
  userId,
  circleId = null,
  onSync,
  eventDebounceMs = DEFAULT_EVENT_DEBOUNCE_MS,
  focusThrottleMs = DEFAULT_FOCUS_THROTTLE_MS,
  fallbackPollMs = DEFAULT_FALLBACK_POLL_MS,
  connectedPollMs = DEFAULT_CONNECTED_POLL_MS,
  reconnectBaseMs = DEFAULT_RECONNECT_BASE_MS,
  reconnectMaxMs = DEFAULT_RECONNECT_MAX_MS
}: CircleRealtimeOptions): void {
  const onSyncRef = useRef(onSync);
  onSyncRef.current = onSync;

  useEffect(() => {
    if (!userId || typeof window === 'undefined') return;

    let disposed = false;
    let source: EventSource | null = null;
    let connected = false;
    let sawConnectionError = false;
    let reconnectAttempt = 0;
    let reconnectTimer: number | null = null;
    let debounceTimer: number | null = null;
    let pollTimer: number | null = null;
    let pendingWhileHidden = false;
    let lastSyncAt = 0;

    const isVisible = () =>
      typeof document === 'undefined' || document.visibilityState !== 'hidden';

    const triggerSync = (respectThrottle: boolean) => {
      if (disposed) return;
      const now = Date.now();
      if (respectThrottle && now - lastSyncAt < focusThrottleMs) return;
      lastSyncAt = now;
      try {
        const result = onSyncRef.current();
        if (result && typeof (result as Promise<void>).catch === 'function') {
          (result as Promise<void>).catch(() => undefined);
        }
      } catch {
        // Refresh failures must never break the current interface.
      }
    };

    const stopPolling = () => {
      if (pollTimer !== null) {
        window.clearInterval(pollTimer);
        pollTimer = null;
      }
    };

    const restartPolling = () => {
      stopPolling();
      const interval = connected ? connectedPollMs : fallbackPollMs;
      if (!Number.isFinite(interval) || interval <= 0) return;
      pollTimer = window.setInterval(() => {
        if (disposed || !isVisible()) return;
        triggerSync(true);
      }, interval);
    };

    const scheduleEventSync = () => {
      if (disposed) return;
      if (!isVisible()) {
        pendingWhileHidden = true;
        return;
      }
      if (debounceTimer !== null) return;
      debounceTimer = window.setTimeout(() => {
        debounceTimer = null;
        if (disposed) return;
        if (!isVisible()) {
          pendingWhileHidden = true;
          return;
        }
        triggerSync(false);
      }, eventDebounceMs);
    };

    const clearReconnectTimer = () => {
      if (reconnectTimer !== null) {
        window.clearTimeout(reconnectTimer);
        reconnectTimer = null;
      }
    };

    const EventSourceCtor =
      typeof EventSource !== 'undefined' ? EventSource : null;

    function connect() {
      if (disposed || !EventSourceCtor || source) return;
      clearReconnectTimer();

      let es: EventSource;
      try {
        es = new EventSourceCtor(EVENTS_URL, { withCredentials: true });
      } catch {
        connected = false;
        restartPolling();
        scheduleReconnect();
        return;
      }
      source = es;

      es.onopen = () => {
        if (disposed || source !== es) return;
        connected = true;
        reconnectAttempt = 0;
        restartPolling();
        if (sawConnectionError) {
          sawConnectionError = false;
          // Catch up on anything missed while the stream was disconnected.
          if (isVisible()) triggerSync(false);
          else pendingWhileHidden = true;
        }
      };

      es.onerror = () => {
        if (disposed || source !== es) return;
        connected = false;
        sawConnectionError = true;
        try {
          es.close();
        } catch {
          // Ignore close errors on an already broken stream.
        }
        source = null;
        restartPolling();
        scheduleReconnect();
      };

      es.addEventListener('circle', (event: MessageEvent) => {
        if (disposed || source !== es) return;
        const parsed = parseCircleEvent(event.data);
        if (!parsed) return;
        if (circleId && parsed.circleId !== circleId) return;
        scheduleEventSync();
      });
    }

    function scheduleReconnect() {
      if (disposed || !EventSourceCtor || reconnectTimer !== null) return;
      const delay = Math.min(
        reconnectBaseMs * 2 ** Math.min(reconnectAttempt, 10),
        reconnectMaxMs
      );
      reconnectAttempt += 1;
      reconnectTimer = window.setTimeout(() => {
        reconnectTimer = null;
        if (disposed) return;
        if (isVisible() || reconnectAttempt <= 1) connect();
        else scheduleReconnect();
      }, delay);
    }

    const reconnectNow = () => {
      if (disposed || !EventSourceCtor) return;
      if (source) return;
      clearReconnectTimer();
      reconnectAttempt = 0;
      connect();
    };

    const handleVisibility = () => {
      if (disposed) return;
      if (isVisible()) {
        if (pendingWhileHidden) {
          pendingWhileHidden = false;
          triggerSync(false);
        } else {
          triggerSync(true);
        }
        reconnectNow();
      }
    };

    const handleFocus = () => {
      if (disposed || !isVisible()) return;
      triggerSync(true);
    };

    const handleOnline = () => {
      if (disposed) return;
      // We are about to sync immediately, so a successful reconnect should not
      // run a duplicate catch-up refresh; a later stream failure re-arms catch-up.
      sawConnectionError = false;
      reconnectNow();
      triggerSync(false);
    };

    const handleOffline = () => {
      if (disposed) return;
      // While offline, stop scheduled reconnect attempts and close the stream.
      // Fallback polling remains registered and the online event reconnects
      // immediately when connectivity returns.
      clearReconnectTimer();
      if (source) {
        try {
          source.close();
        } catch {
          // Ignore close errors.
        }
        source = null;
      }
      connected = false;
      reconnectAttempt = 0;
      restartPolling();
    };

    connect();
    restartPolling();
    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('focus', handleFocus);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      disposed = true;
      clearReconnectTimer();
      if (debounceTimer !== null) window.clearTimeout(debounceTimer);
      stopPolling();
      if (source) {
        try {
          source.close();
        } catch {
          // Ignore close errors.
        }
        source = null;
      }
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('focus', handleFocus);
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [
    userId,
    circleId,
    eventDebounceMs,
    focusThrottleMs,
    fallbackPollMs,
    connectedPollMs,
    reconnectBaseMs,
    reconnectMaxMs
  ]);
}
