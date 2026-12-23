'use client';

import { useI18n } from '@/i18n';
import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { AlertCircle, BookOpen, Loader2 } from 'lucide-react';
import { safeNextPath } from '@/lib/routes';
import { PalmLeafCard } from './PalmLeafCard';

export function ManuscriptLoading({ label = 'Opening the manuscript…' }: { label?: string }) {
  const { t } = useI18n();
  return (
    <PalmLeafCard variant="surface" className="py-16 text-center">
      <Loader2 className="h-5 w-5 animate-spin text-manuscript-accent mx-auto" aria-hidden="true" />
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
      <AlertCircle className="h-5 w-5 text-manuscript-dark mx-auto" aria-hidden="true" />
      <p className="text-sm text-manuscript-ink">{t(message)}</p>
      {onRetry ? (
        <button type="button" onClick={onRetry} className="btn btn-primary btn-sm">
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
      <BookOpen className="h-5 w-5 text-manuscript-accent mx-auto" aria-hidden="true" />
      <h2 className="font-serif text-lg font-semibold text-manuscript-ink">{t(title)}</h2>
      <p className="text-sm text-manuscript-muted max-w-md mx-auto leading-relaxed">{t(description)}</p>
      {actionHref && actionLabel ? (
        <Link href={actionHref} className="btn btn-primary btn-sm mt-2">
          {t(actionLabel)}
        </Link>
      ) : null}
    </PalmLeafCard>
  );
}

export function SignInPrompt({ feature }: { feature: string }) {
  const { t } = useI18n();
  const pathname = usePathname();
  const next = safeNextPath(pathname);
  const nextQuery = next === '/' ? '' : `?next=${encodeURIComponent(next)}`;
  return (
    <PalmLeafCard variant="surface" withBindingHoles className="py-12 text-center space-y-4">
      <p className="manuscript-eyebrow">{t("Oolaichuvadi Companion")}</p>
      <h2 className="font-serif text-xl sm:text-2xl font-semibold text-manuscript-ink">
        {t("Begin your reading journey")}
      </h2>
      <p className="text-sm text-manuscript-muted max-w-md mx-auto leading-relaxed">
        {t('Sign in to access {feature}.', {feature: t(feature)})}
      </p>
      <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
        <Link href={`/login${nextQuery}`} className="btn btn-primary">
          {t("Sign In")}
        </Link>
        <Link href={`/register${nextQuery}`} className="btn btn-secondary">
          {t("Create Account")}
        </Link>
      </div>
    </PalmLeafCard>
  );
}
