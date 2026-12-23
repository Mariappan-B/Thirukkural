'use client';

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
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

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserSummary | null>(null);
  const [stats, setStats] = useState<UserStats | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    try {
      const data = await apiFetch<{ user: UserSummary; stats: UserStats }>('/api/auth/me');
      setUser(data.user);
      setStats(data.stats);
    } catch {
      // Any failed verification (expired/invalid session, revoked cookie, or
      // server error) must not leave previously authenticated UI state visible.
      setUser(null);
      setStats(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const setSessionUser = useCallback((nextUser: UserSummary | null) => {
    setUser(nextUser);
    if (!nextUser) setStats(null);
  }, []);

  const logout = useCallback(async () => {
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' });
    } finally {
      setUser(null);
      setStats(null);
    }
  }, []);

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
