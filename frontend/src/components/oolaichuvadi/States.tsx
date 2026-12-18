'use client';

import { useI18n } from '@/i18n';
import React from 'react';
import Link from 'next/link';
import { AlertCircle, BookOpen, Loader2 } from 'lucide-react';
import { PalmLeafCard } from './PalmLeafCard';

export function ManuscriptLoading({ label = 'Opening the manuscript…' }: { label?: string }) {
  const { t } = useI18n();
  return (
    <PalmLeafCard variant="surface" className="py-14 text-center">
      <Loader2 className="h-6 w-6 animate-spin text-manuscript-accent mx-auto" aria-hidden="true" />
      <p className="mt-3 text-sm text-manuscript-muted">{t(label)}</p>
    </PalmLeafCard>
  );
}

export function ManuscriptError({
  message,
  onRetry
}: {
  message: string;
  onRetry?: () => void;
}) {
  const { t } = useI18n();
  return (
    <PalmLeafCard variant="card" className="py-10 text-center space-y-3">
      <AlertCircle className="h-6 w-6 text-manuscript-dark mx-auto" aria-hidden="true" />
      <p className="text-sm text-manuscript-ink">{t(message)}</p>
      {onRetry ? (
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex items-center px-4 py-2 text-xs font-medium rounded-sm border border-manuscript-dark bg-manuscript-accent text-manuscript-surface hover:bg-manuscript-dark cursor-pointer"
        >
          {t("Try again")}
        </button>
      ) : null}
    </PalmLeafCard>
  );
}

export function ManuscriptEmpty({
  title,
  description,
  actionHref,
  actionLabel
}: {
  title: string;
  description: string;
  actionHref?: string;
  actionLabel?: string;
}) {
  const { t } = useI18n();
  return (
    <PalmLeafCard variant="card" className="py-12 text-center space-y-3">
      <BookOpen className="h-6 w-6 text-manuscript-accent mx-auto" aria-hidden="true" />
      <h2 className="font-serif text-lg font-semibold text-manuscript-ink">{t(title)}</h2>
      <p className="text-sm text-manuscript-muted max-w-md mx-auto leading-relaxed">{t(description)}</p>
      {actionHref && actionLabel ? (
        <Link
          href={actionHref}
          className="inline-flex items-center mt-2 px-5 py-2.5 text-sm font-medium rounded-sm border border-manuscript-dark bg-manuscript-accent text-manuscript-surface hover:bg-manuscript-dark"
        >
          {t(actionLabel)}
        </Link>
      ) : null}
    </PalmLeafCard>
  );
}

export function SignInPrompt({ feature }: { feature: string }) {
  const { t } = useI18n();
  return (
    <PalmLeafCard variant="surface" withBindingHoles className="py-10 text-center space-y-4">
      <h2 className="font-serif text-xl sm:text-2xl font-semibold text-manuscript-ink">
        {t("Begin your reading journey")}
      </h2>
      <p className="text-sm text-manuscript-muted max-w-md mx-auto leading-relaxed">
        {t('Sign in to access {feature}.', {feature: t(feature)})}
      </p>
      <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
        <Link
          href="/login"
          className="px-5 py-2.5 text-sm font-medium rounded-sm border border-manuscript-dark bg-manuscript-accent text-manuscript-surface hover:bg-manuscript-dark"
        >
          {t("Sign In")}
        </Link>
        <Link
          href="/register"
          className="px-5 py-2.5 text-sm font-medium rounded-sm border border-manuscript-border bg-manuscript-bg text-manuscript-ink hover:bg-manuscript-card"
        >
          {t("Create Account")}
        </Link>
      </div>
    </PalmLeafCard>
  );
}
