'use client';

import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { apiFetch } from './api';
import type { UserStats, UserSummary } from './types';

interface AuthContextValue {
  user: UserSummary | null;
  stats: UserStats | null;
  loading: boolean;
  refresh: () => Promise<void>;
  setSessionUser: (user: UserSummary | null) => void;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);
const AUTH_SYNC_KEY = 'thirukkural.authSync';

/**
 * Tells other tabs/windows of the same browser that the shared session cookie
 * changed, so they re-verify /api/auth/me instead of rendering a previous
 * account's identity or circle permissions.
 */
export function broadcastAuthChange(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(AUTH_SYNC_KEY, `${Date.now()}-${Math.random()}`);
  } catch {
    // Storage can be unavailable in private/sandboxed contexts; same-tab state still works.
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserSummary | null>(null);
  const [stats, setStats] = useState<UserStats | null>(null);
  const [loading, setLoading] = useState(true);
  const authRequestSeq = useRef(0);

  const refresh = useCallback(async () => {
    const seq = ++authRequestSeq.current;
    try {
      const data = await apiFetch<{ user: UserSummary; stats: UserStats }>('/api/auth/me');
      if (seq !== authRequestSeq.current) return;
      setUser(data.user);
      setStats(data.stats);
    } catch {
      if (seq !== authRequestSeq.current) return;
      // Any failed verification (expired/invalid session, revoked cookie, or
      // server error) must not leave previously authenticated UI state visible.
      setUser(null);
      setStats(null);
    } finally {
      if (seq === authRequestSeq.current) setLoading(false);
    }
  }, []);

  const setSessionUser = useCallback((nextUser: UserSummary | null) => {
    // Invalidate any in-flight /me check from before this explicit session update.
    authRequestSeq.current += 1;
    setUser(nextUser);
    if (!nextUser) setStats(null);
    setLoading(false);
  }, []);

  const logout = useCallback(async () => {
    authRequestSeq.current += 1;
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' });
    } finally {
      setUser(null);
      setStats(null);
      setLoading(false);
      broadcastAuthChange();
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    function handleStorage(event: StorageEvent) {
      if (event.key === AUTH_SYNC_KEY) void refresh();
    }
    function handleVisibility() {
      if (document.visibilityState === 'visible') void refresh();
    }
    window.addEventListener('storage', handleStorage);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.removeEventListener('storage', handleStorage);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [refresh]);

  return (
    <AuthContext.Provider value={{ user, stats, loading, refresh, setSessionUser, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
