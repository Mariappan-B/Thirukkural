'use client';


import { useI18n } from '@/i18n';
import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import { ApiError, apiFetch } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import type { UserSummary } from '@/lib/types';
import { PalmLeafCard } from './PalmLeafCard';

export function AuthForm({ mode }: { mode: 'login' | 'register' }) {
  const { t, language, errorKey } = useI18n();
  const router = useRouter();
  const { setSessionUser, refresh } = useAuth();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const isRegister = mode === 'register';

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (isRegister && password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setSubmitting(true);
    try {
      const endpoint = isRegister ? '/api/auth/register' : '/api/auth/login';
      const data = await apiFetch<{ user: UserSummary }>(endpoint, {
        method: 'POST',
        body: JSON.stringify({
          username: username.trim(),
          password,
          ...(isRegister ? { timezone: 'Asia/Kolkata', preferredLanguage: language } : {})
        })
      });
      setSessionUser(data.user);
      await refresh();
      router.push('/');
    } catch (err) {
      if (err instanceof ApiError) {
        setError(errorKey(err.message));
      } else {
        setError("Could not connect to the server. Please try again.");
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <PalmLeafCard variant="surface" withBindingHoles className="max-w-md mx-auto">
      <div className="text-center mb-6">
        <p className="text-xs uppercase tracking-[0.14em] text-manuscript-accent mb-1">
          {isRegister ? t("New Reader") : t("Welcome Back")}
        </p>
        <h1 className="font-serif text-2xl font-semibold text-manuscript-ink">
          {isRegister ? t("Create Your Reading Ledger") : t("Sign In to Thirukkural")}
        </h1>
        <p className="mt-1.5 text-sm text-manuscript-muted">
          {t("Simple username and password — no email or social sign-in required.")}
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-1.5">
          <label htmlFor="auth-username" className="block text-sm font-medium text-manuscript-ink">
            {t("Username")}
          </label>
          <input
            id="auth-username"
            name="username"
            type="text"
            autoComplete="username"
            required
            minLength={3}
            maxLength={32}
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder={t("e.g. anbu.tamil")}
            className="w-full rounded-sm border border-manuscript-border bg-manuscript-bg px-3.5 py-2.5 text-sm text-manuscript-ink placeholder:text-manuscript-muted/70"
          />
          {isRegister ? (
            <p className="text-[11px] text-manuscript-muted">
              {t("3–32 characters: letters, numbers, dots, underscores, or hyphens.")}
            </p>
          ) : null}
        </div>

        <div className="space-y-1.5">
          <label htmlFor="auth-password" className="block text-sm font-medium text-manuscript-ink">
            {t("Password")}
          </label>
          <input
            id="auth-password"
            name="password"
            type="password"
            autoComplete={isRegister ? 'new-password' : 'current-password'}
            required
            minLength={isRegister ? 8 : 1}
            maxLength={128}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full rounded-sm border border-manuscript-border bg-manuscript-bg px-3.5 py-2.5 text-sm text-manuscript-ink"
          />
        </div>

        {isRegister ? (
          <div className="space-y-1.5">
            <label htmlFor="auth-confirm" className="block text-sm font-medium text-manuscript-ink">
              {t("Confirm Password")}
            </label>
            <input
              id="auth-confirm"
              name="confirmPassword"
              type="password"
              autoComplete="new-password"
              required
              minLength={8}
              maxLength={128}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="w-full rounded-sm border border-manuscript-border bg-manuscript-bg px-3.5 py-2.5 text-sm text-manuscript-ink"
            />
          </div>
        ) : null}

        {error ? (
          <div role="alert" className="rounded-sm border border-manuscript-dark/50 bg-manuscript-card px-3.5 py-2.5 text-sm text-manuscript-dark">
            {t(error)}
          </div>
        ) : null}

        <button
          type="submit"
          disabled={submitting}
          className="w-full inline-flex items-center justify-center gap-2 rounded-sm bg-manuscript-accent hover:bg-manuscript-dark text-manuscript-surface border border-manuscript-dark px-5 py-2.5 text-sm font-medium transition-colors disabled:opacity-60 cursor-pointer"
        >
          {submitting ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
          <span>{isRegister ? t("Begin Reading from Kural 1") : t("Sign In")}</span>
        </button>
      </form>

      <p className="mt-6 text-center text-xs text-manuscript-muted">
        {isRegister ? (
          <>
            {t("Already have a reading ledger?")}{' '}
            <Link href="/login" className="font-medium text-manuscript-accent underline underline-offset-4">
              {t("Sign in")}
            </Link>
          </>
        ) : (
          <>
            {t("New to this reading companion?")}{' '}
            <Link href="/register" className="font-medium text-manuscript-accent underline underline-offset-4">
              {t("Create an account")}
            </Link>
          </>
        )}
      </p>
    </PalmLeafCard>
  );
}
