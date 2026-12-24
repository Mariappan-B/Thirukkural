'use client';

import { useI18n } from '@/i18n';
import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import { ApiError, apiFetch } from '@/lib/api';
import { broadcastAuthChange, useAuth } from '@/lib/auth-context';
import { safeNextPath } from '@/lib/routes';
import type { UserSummary } from '@/lib/types';
import { LogoMark } from './LogoMark';
import { PalmLeafCard } from './PalmLeafCard';

export function AuthForm({
  mode,
  embedded = false
}: {
  mode: 'login' | 'register';
  embedded?: boolean;
}) {
  const { t, language, errorKey } = useI18n();
  const router = useRouter();
  const { setSessionUser, refresh } = useAuth();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [nextPath, setNextPath] = useState('/');

  const isRegister = mode === 'register';

  useEffect(() => {
    const raw = new URLSearchParams(window.location.search).get('next');
    setNextPath(safeNextPath(raw));
  }, []);

  function destinationAfterAuth() {
    const raw = new URLSearchParams(window.location.search).get('next');
    return safeNextPath(raw ?? nextPath);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (isRegister && password !== confirmPassword) {
      setError('Passwords do not match.');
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
      broadcastAuthChange();
      router.push(destinationAfterAuth());
    } catch (err) {
      if (err instanceof ApiError) {
        setError(errorKey(err.message));
      } else {
        setError('Could not connect to the server. Please try again.');
      }
    } finally {
      setSubmitting(false);
    }
  }

  const content = (
    <>
      <div className={embedded ? 'mb-5' : 'text-center mb-7'}>
        <div className={`mb-4 flex ${embedded ? '' : 'justify-center'}`}>
          <LogoMark size="lg" />
        </div>
        <p className="manuscript-eyebrow mb-2">
          {isRegister ? t('New Reader') : t('Welcome Back')}
        </p>
        <h2 className="font-serif text-2xl font-semibold leading-[1.35] text-manuscript-ink">
          {isRegister ? t('Create Your Reading Ledger') : t('Sign In to Thirukkural')}
        </h2>
        <p className="mt-1.5 text-sm text-manuscript-muted leading-relaxed">
          {t('Simple username and password — no email or social sign-in required.')}
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label htmlFor={`auth-username-${mode}`} className="field-label">
            {t('Username')}
          </label>
          <input
            id={`auth-username-${mode}`}
            name="username"
            type="text"
            autoComplete="username"
            required
            minLength={3}
            maxLength={32}
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder={t('e.g. anbu.tamil')}
            className="field-input"
          />
          {isRegister ? (
            <p className="mt-1.5 text-[11px] leading-relaxed text-manuscript-muted">
              {t('3–32 characters: letters, numbers, dots, underscores, or hyphens.')}
            </p>
          ) : null}
        </div>

        <div>
          <label htmlFor={`auth-password-${mode}`} className="field-label">
            {t('Password')}
          </label>
          <input
            id={`auth-password-${mode}`}
            name="password"
            type="password"
            autoComplete={isRegister ? 'new-password' : 'current-password'}
            required
            minLength={isRegister ? 8 : 1}
            maxLength={128}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="field-input"
          />
        </div>

        {isRegister ? (
          <div>
            <label htmlFor={`auth-confirm-${mode}`} className="field-label">
              {t('Confirm Password')}
            </label>
            <input
              id={`auth-confirm-${mode}`}
              name="confirmPassword"
              type="password"
              autoComplete="new-password"
              required
              minLength={8}
              maxLength={128}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="field-input"
            />
          </div>
        ) : null}

        {error ? (
          <div
            role="alert"
            className="rounded-sm border border-manuscript-dark/50 bg-manuscript-card/80 px-3.5 py-2.5 text-sm text-manuscript-dark"
          >
            {t(error)}
          </div>
        ) : null}

        <button type="submit" disabled={submitting} className="btn btn-primary w-full">
          {submitting ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
          <span>{isRegister ? t('Begin Reading from Kural 1') : t('Sign In')}</span>
        </button>
      </form>

      <div className="mt-6 flex items-center gap-3" aria-hidden="true">
        <span className="h-px flex-1 bg-manuscript-border/60" />
        <span className="h-1 w-1 rotate-45 bg-manuscript-border" />
        <span className="h-px flex-1 bg-manuscript-border/60" />
      </div>

      <p className="mt-5 text-center text-xs text-manuscript-muted leading-relaxed">
        {isRegister ? (
          <>
            {t('Already have a reading ledger?')}{' '}
            <Link
              href={nextPath === '/' ? '/login' : `/login?next=${encodeURIComponent(nextPath)}`}
              className="font-medium text-manuscript-accent underline underline-offset-4 hover:text-manuscript-dark"
            >
              {t('Sign in')}
            </Link>
          </>
        ) : (
          <>
            {t('New to this reading companion?')}{' '}
            <Link
              href={nextPath === '/' ? '/register' : `/register?next=${encodeURIComponent(nextPath)}`}
              className="font-medium text-manuscript-accent underline underline-offset-4 hover:text-manuscript-dark"
            >
              {t('Create an account')}
            </Link>
          </>
        )}
      </p>
    </>
  );

  if (embedded) {
    return <div className="w-full">{content}</div>;
  }

  return (
    <PalmLeafCard variant="surface" withBindingHoles className="max-w-md mx-auto w-full">
      {content}
    </PalmLeafCard>
  );
}
