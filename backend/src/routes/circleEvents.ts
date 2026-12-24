import type { NextFunction, Request, Response } from 'express';
import { AppError } from '../lib/errors.js';
import type { RequestWithAuth } from '../middleware/auth.js';
import type { CircleEventBus } from '../services/circleEventBus.js';
import type { SessionRevocationBus } from '../services/sessionRevocationBus.js';

export interface CircleSseOptions {
  /** Heartbeat comment interval in milliseconds. */
  heartbeatMs?: number;
  /** Maximum stream age before the server ends it so the browser reconnects and re-authenticates. */
  maxAgeMs?: number;
  /** Maximum concurrent SSE connections allowed for a single authenticated session. */
  maxConnectionsPerSession?: number;
}

const DEFAULT_HEARTBEAT_MS = 25_000;
const DEFAULT_MAX_AGE_MS = 15 * 60 * 1000;
const DEFAULT_MAX_CONNECTIONS_PER_SESSION = 5;

export type CircleSseHandler = (req: Request, res: Response, next: NextFunction) => void;

export function createCircleEventsHandler(
  circleEventBus: CircleEventBus,
  sessionRevocationBus: SessionRevocationBus,
  options: CircleSseOptions = {}
): CircleSseHandler {
  const heartbeatMs = options.heartbeatMs ?? DEFAULT_HEARTBEAT_MS;
  const maxAgeMs = options.maxAgeMs ?? DEFAULT_MAX_AGE_MS;
  const maxConnectionsPerSession =
    options.maxConnectionsPerSession ?? DEFAULT_MAX_CONNECTIONS_PER_SESSION;

  // Tracks active streams per authenticated session so one session cannot hold
  // an unbounded number of streams open.
  const connectionsBySession = new Map<string, Set<() => void>>();

  return (req, res, next) => {
    const authReq = req as RequestWithAuth;
    const userId = authReq.authUser?.id;
    const sessionId = authReq.sessionId;
    if (!userId || !sessionId) {
      next(new AppError(401, 'UNAUTHORIZED', 'Please sign in to continue.'));
      return;
    }
    const activeUserId: string = userId;
    const activeSessionId: string = sessionId;

    const existingConnections = connectionsBySession.get(activeSessionId);
    if (existingConnections && existingConnections.size >= maxConnectionsPerSession) {
      next(
        new AppError(
          429,
          'TOO_MANY_STREAMS',
          'Too many open real-time connections for this session. Please close another tab and try again.'
        )
      );
      return;
    }

    res.status(200);
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders();
    req.socket.setTimeout(0);
    req.socket.setNoDelay(true);

    let closed = false;
    let backpressured = false;
    let unsubscribeEvents: (() => void) | null = null;
    let unsubscribeRevocation: (() => void) | null = null;
    let heartbeat: NodeJS.Timeout | null = null;
    let maxAgeTimer: NodeJS.Timeout | null = null;

    function cleanup(): void {
      if (closed) return;
      closed = true;
      backpressured = false;
      if (heartbeat) {
        clearInterval(heartbeat);
        heartbeat = null;
      }
      if (maxAgeTimer) {
        clearTimeout(maxAgeTimer);
        maxAgeTimer = null;
      }
      unsubscribeEvents?.();
      unsubscribeEvents = null;
      unsubscribeRevocation?.();
      unsubscribeRevocation = null;
      res.removeListener('close', onClose);
      res.removeListener('error', onError);
      res.removeListener('drain', onDrain);
      const active = connectionsBySession.get(activeSessionId);
      if (active) {
        active.delete(cleanup);
        if (active.size === 0) connectionsBySession.delete(activeSessionId);
      }
    }

    function terminate(): void {
      if (closed) return;
      cleanup();
      if (!res.writableEnded && !res.destroyed) {
        try {
          res.end();
        } catch {
          try {
            res.destroy();
          } catch {
            // The socket is already gone.
          }
        }
      }
    }

    function onClose(): void {
      cleanup();
    }

    function onError(): void {
      cleanup();
    }

    function onDrain(): void {
      backpressured = false;
    }

    function writeChunk(chunk: string): void {
      if (closed) return;
      if (res.writableEnded || res.destroyed) {
        cleanup();
        return;
      }
      try {
        if (res.write(chunk) === false) {
          // Stop queueing further frames until the socket drains so a slow or
          // disconnected client cannot grow server memory without bound. The
          // client's safety poll/reconnect catches up on any skipped events.
          backpressured = true;
        }
      } catch {
        terminate();
      }
    }

    // Register every resource before the first write so an early write failure
    // always has a fully initialized, idempotent cleanup path.
    let sessionConnections = connectionsBySession.get(activeSessionId);
    if (!sessionConnections) {
      sessionConnections = new Set();
      connectionsBySession.set(activeSessionId, sessionConnections);
    }
    sessionConnections.add(cleanup);

    res.on('close', onClose);
    res.on('error', onError);
    res.on('drain', onDrain);

    unsubscribeEvents = circleEventBus.subscribe(activeUserId, (event) => {
      if (closed || backpressured) return;
      writeChunk(`id: ${event.id}\nevent: circle\ndata: ${JSON.stringify(event)}\n\n`);
    });

    unsubscribeRevocation = sessionRevocationBus.subscribe(activeSessionId, () => {
      terminate();
    });

    heartbeat = setInterval(() => {
      if (closed || backpressured) return;
      writeChunk(': heartbeat\n\n');
    }, heartbeatMs);
    heartbeat.unref?.();

    // Periodically reconnect so the browser re-validates the session cookie
    // (logout, expiry, or revocation) instead of holding a stale stream forever.
    maxAgeTimer = setTimeout(() => {
      terminate();
    }, maxAgeMs);
    maxAgeTimer.unref?.();

    writeChunk('retry: 3000\n\n');
    writeChunk(
      `event: ready\ndata: ${JSON.stringify({ connectedAt: new Date().toISOString() })}\n\n`
    );
  };
}
