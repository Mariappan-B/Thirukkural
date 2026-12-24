export type CircleEventType =
  | 'circle.updated'
  | 'circle.deleted'
  | 'membership.changed'
  | 'invitation.changed'
  | 'progress.changed';

export interface CircleEventInput {
  type: CircleEventType;
  circleId: string;
  occurredAt?: string;
}

export interface CircleEvent {
  id: string;
  type: CircleEventType;
  circleId: string;
  occurredAt: string;
}

export interface CircleEventBus {
  /**
   * Subscribes to events addressed to a single authenticated user. The returned
   * function removes the listener and is safe to call more than once.
   */
  subscribe(userId: string, listener: (event: CircleEvent) => void): () => void;
  /**
   * Publishes an event to the given users. Recipients are deduplicated and user
   * IDs are never exposed to other recipients.
   */
  publish(userIds: Iterable<string>, event: CircleEventInput): void;
  subscriberCount(userId?: string): number;
}

/**
 * Lightweight process-local pub/sub used by authenticated SSE connections.
 * Events contain only a circle ID and a change category — never private circle
 * content. Recipient selection is always performed by the circle service against
 * current active memberships before publishing.
 *
 * Multi-instance limitation: listeners only receive events published inside the
 * same Node.js process. Running multiple backend replicas without a shared
 * pub/sub bridge (for example Redis or PostgreSQL LISTEN/NOTIFY) means a client
 * connected to one replica will not receive events published on another until
 * it refreshes on focus/visibility or its connected safety poll fires (see
 * frontend/src/lib/circle-realtime.ts).
 */
export function createCircleEventBus(): CircleEventBus {
  const subscribers = new Map<string, Set<(event: CircleEvent) => void>>();
  let sequence = 0;

  return {
    subscribe(userId, listener) {
      let listeners = subscribers.get(userId);
      if (!listeners) {
        listeners = new Set();
        subscribers.set(userId, listeners);
      }
      listeners.add(listener);
      let active = true;
      return () => {
        if (!active) return;
        active = false;
        const current = subscribers.get(userId);
        if (!current) return;
        current.delete(listener);
        if (current.size === 0) subscribers.delete(userId);
      };
    },

    publish(userIds, input) {
      const targets = Array.from(new Set(userIds)).filter((id) => typeof id === 'string' && id.length > 0);
      if (targets.length === 0) return;

      sequence += 1;
      const event: CircleEvent = {
        id: `${Date.now().toString(36)}-${sequence.toString(36)}`,
        type: input.type,
        circleId: input.circleId,
        occurredAt: input.occurredAt ?? new Date().toISOString()
      };

      for (const userId of targets) {
        const listeners = subscribers.get(userId);
        if (!listeners) continue;
        for (const listener of Array.from(listeners)) {
          try {
            listener(event);
          } catch {
            // One broken subscriber (for example a disconnected stream) must not
            // prevent delivery to the user's other open tabs or devices.
          }
        }
      }
    },

    subscriberCount(userId) {
      if (userId !== undefined) {
        return subscribers.get(userId)?.size ?? 0;
      }
      let total = 0;
      for (const listeners of subscribers.values()) total += listeners.size;
      return total;
    }
  };
}
