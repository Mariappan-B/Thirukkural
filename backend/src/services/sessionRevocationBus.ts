export interface SessionRevocationBus {
  /**
   * Registers a listener invoked when the given session is explicitly revoked.
   * The returned function removes the listener and is safe to call more than once.
   */
  subscribe(sessionId: string, listener: () => void): () => void;
  /** Notifies all listeners for a revoked session and clears them. */
  revoke(sessionId: string): void;
  /** Revokes several sessions, ignoring duplicates and empty identifiers. */
  revokeMany(sessionIds: Iterable<string>): void;
  subscriberCount(sessionId?: string): number;
}

/**
 * Lightweight in-process notifier used to close authenticated SSE streams as
 * soon as their session is revoked (logout, password change, account deletion).
 *
 * This notifier is process-local; in a multi-instance deployment a stream held
 * by another replica is not notified immediately. Streams still re-authenticate
 * and reconnect on their max-age timer, and no new events are published to an
 * already-revoked session because authenticated API requests fail first.
 */
export function createSessionRevocationBus(): SessionRevocationBus {
  const subscribers = new Map<string, Set<() => void>>();

  function revoke(sessionId: string): void {
    if (!sessionId) return;
    const listeners = subscribers.get(sessionId);
    if (!listeners) return;
    subscribers.delete(sessionId);
    for (const listener of Array.from(listeners)) {
      try {
        listener();
      } catch {
        // One broken connection must not prevent closing the session's other streams.
      }
    }
  }

  return {
    subscribe(sessionId, listener) {
      if (!sessionId) return () => undefined;
      let listeners = subscribers.get(sessionId);
      if (!listeners) {
        listeners = new Set();
        subscribers.set(sessionId, listeners);
      }
      listeners.add(listener);
      let active = true;
      return () => {
        if (!active) return;
        active = false;
        const current = subscribers.get(sessionId);
        if (!current) return;
        current.delete(listener);
        if (current.size === 0) subscribers.delete(sessionId);
      };
    },

    revoke,

    revokeMany(sessionIds) {
      for (const sessionId of new Set(sessionIds)) {
        if (typeof sessionId === 'string' && sessionId.length > 0) revoke(sessionId);
      }
    },

    subscriberCount(sessionId) {
      if (sessionId !== undefined) {
        return subscribers.get(sessionId)?.size ?? 0;
      }
      let total = 0;
      for (const listeners of subscribers.values()) total += listeners.size;
      return total;
    }
  };
}
