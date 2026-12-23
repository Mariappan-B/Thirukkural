import React from 'react';
import { cleanup, render, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppShell } from '@/components/oolaichuvadi/AppShell';

const state = vi.hoisted(() => ({
  user: null as null | { id: string; username: string; preferredLanguage: 'ta' | 'en' | 'tl' },
  loading: false,
  pathname: '/journey',
  replace: vi.fn()
}));

vi.mock('next/navigation', () => ({
  usePathname: () => state.pathname,
  useRouter: () => ({ replace: state.replace, push: vi.fn(), refresh: vi.fn() })
}));

vi.mock('@/lib/auth-context', () => ({
  useAuth: () => ({
    user: state.user,
    loading: state.loading,
    stats: null,
    logout: vi.fn(),
    refresh: vi.fn(),
    setSessionUser: vi.fn()
  })
}));

vi.mock('@/i18n', () => ({
  useI18n: () => ({
    t: (key: string) => key,
    language: 'ta' as const,
    setLanguage: vi.fn(),
    preferenceError: false
  }),
  languages: ['ta', 'en', 'tl'] as const,
  isLanguage: (value: unknown) => value === 'ta' || value === 'en' || value === 'tl'
}));

describe('AppShell client-side route guard', () => {
  beforeEach(() => {
    state.user = null;
    state.loading = false;
    state.pathname = '/journey';
    state.replace.mockReset();
  });

  afterEach(() => {
    cleanup();
  });

  it('redirects an unauthenticated visitor away from a private route with a return path', async () => {
    const { queryByText } = render(
      <AppShell>
        <div>Private journey</div>
      </AppShell>
    );
    expect(queryByText('Private journey')).toBeNull();
    expect(queryByText('Checking your session…')).toBeTruthy();
    await waitFor(() =>
      expect(state.replace).toHaveBeenCalledWith('/login?next=%2Fjourney')
    );
  });

  it('does not redirect on the public landing page', async () => {
    state.pathname = '/';
    const { queryByText } = render(
      <AppShell>
        <div>Landing</div>
      </AppShell>
    );
    expect(queryByText('Landing')).toBeTruthy();
    await waitFor(() => expect(state.replace).not.toHaveBeenCalled());
  });

  it('waits while the auth session is still loading without exposing private content', async () => {
    state.loading = true;
    const { queryByText } = render(
      <AppShell>
        <div>Private loading content</div>
      </AppShell>
    );
    expect(queryByText('Private loading content')).toBeNull();
    expect(queryByText('Checking your session…')).toBeTruthy();
    await waitFor(() => expect(state.replace).not.toHaveBeenCalled());
  });

  it('renders private content for an authenticated reader', async () => {
    state.user = { id: 'reader-1', username: 'reader', preferredLanguage: 'ta' };
    const { queryByText } = render(
      <AppShell>
        <div>Private journey</div>
      </AppShell>
    );
    expect(queryByText('Private journey')).toBeTruthy();
    expect(queryByText('Checking your session…')).toBeNull();
    await waitFor(() => expect(state.replace).not.toHaveBeenCalled());
  });
});
