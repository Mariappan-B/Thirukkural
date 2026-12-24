import React from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider, useAuth } from '@/lib/auth-context';

const api = vi.hoisted(() => ({
  apiFetch: vi.fn()
}));

vi.mock('@/lib/api', () => ({
  ApiError: class ApiError extends Error {},
  apiFetch: (...args: unknown[]) => api.apiFetch(...args)
}));

const mari = {
  id: 'user-mari',
  username: 'mari',
  timezone: 'Asia/Kolkata',
  journeyStartDate: '2026-12-01',
  createdAt: '2026-12-01T00:00:00.000Z'
};
const test1 = {
  id: 'user-test1',
  username: 'test1',
  timezone: 'Asia/Kolkata',
  journeyStartDate: '2026-12-01',
  createdAt: '2026-12-01T00:00:00.000Z'
};
const stats = {
  totalCompleted: 0,
  currentStreak: 0,
  longestStreak: 0,
  progressPercent: 0,
  journeyDayNumber: 1,
  journeyCompleted: false,
  pendingCount: 0
};

function Consumer() {
  const { user, loading, setSessionUser, logout } = useAuth();
  return (
    <div>
      <span data-testid="identity">{`${loading ? 'loading' : 'ready'}:${user?.username ?? 'guest'}`}</span>
      <button type="button" onClick={() => setSessionUser(test1)}>
        set-test1
      </button>
      <button type="button" onClick={() => void logout()}>
        logout
      </button>
    </div>
  );
}

beforeEach(() => {
  localStorage.clear();
  api.apiFetch.mockReset();
});

afterEach(() => cleanup());

describe('AuthProvider cross-account synchronization', () => {
  it('re-verifies the session when another tab changes the signed-in account', async () => {
    api.apiFetch.mockResolvedValueOnce({ user: mari, stats }).mockResolvedValueOnce({
      user: test1,
      stats
    });

    render(
      <AuthProvider>
        <Consumer />
      </AuthProvider>
    );

    await waitFor(() => expect(screen.getByTestId('identity')).toHaveTextContent('ready:mari'));

    act(() => {
      localStorage.setItem('thirukkural.authSync', 'changed-in-other-tab');
      window.dispatchEvent(
        new StorageEvent('storage', {
          key: 'thirukkural.authSync',
          newValue: 'changed-in-other-tab'
        })
      );
    });

    await waitFor(() => expect(screen.getByTestId('identity')).toHaveTextContent('ready:test1'));
    expect(api.apiFetch).toHaveBeenCalledTimes(2);
    expect(api.apiFetch).toHaveBeenLastCalledWith('/api/auth/me');
  });

  it('prevents a stale initial /me failure from clearing a newly set session user', async () => {
    let rejectInitial: ((error: unknown) => void) | null = null;
    api.apiFetch.mockImplementationOnce(
      () =>
        new Promise((_, reject) => {
          rejectInitial = reject;
        })
    );

    render(
      <AuthProvider>
        <Consumer />
      </AuthProvider>
    );
    expect(screen.getByTestId('identity')).toHaveTextContent('loading:guest');

    fireEvent.click(screen.getByRole('button', { name: 'set-test1' }));
    expect(screen.getByTestId('identity')).toHaveTextContent('ready:test1');

    await act(async () => {
      rejectInitial!(new Error('stale unauthenticated response'));
      await Promise.resolve();
    });

    expect(screen.getByTestId('identity')).toHaveTextContent('ready:test1');
  });

  it('logs out locally and broadcasts the change to other tabs', async () => {
    api.apiFetch.mockResolvedValueOnce({ user: mari, stats }).mockResolvedValueOnce({ ok: true });

    render(
      <AuthProvider>
        <Consumer />
      </AuthProvider>
    );
    await waitFor(() => expect(screen.getByTestId('identity')).toHaveTextContent('ready:mari'));

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'logout' }));
      await Promise.resolve();
    });

    expect(screen.getByTestId('identity')).toHaveTextContent('ready:guest');
    expect(localStorage.getItem('thirukkural.authSync')).toBeTruthy();
  });
});
