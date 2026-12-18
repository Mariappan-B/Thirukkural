'use client';


import { useI18n } from '@/i18n';
import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ArrowLeft, ArrowRight, BookOpen } from 'lucide-react';
import { ApiError, apiFetch } from '@/lib/api';
import type { KuralItem } from '@/lib/types';
import {
  CommentarySection,
  KuralVerse,
  ManuscriptDivider,
  ManuscriptError,
  ManuscriptLoading,
  OolaichuvadiPage,
  PalmLeafCard
} from '@/components/oolaichuvadi';

export default function KuralDetailPage() {
  const { t, errorKey } = useI18n();
  const params = useParams<{ id: string }>();
  const kuralNumber = Number(params.id);
  const [kural, setKural] = useState<KuralItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadKural = useCallback(async () => {
    if (!Number.isInteger(kuralNumber) || kuralNumber < 1 || kuralNumber > 1330) {
      setError('Kural number must be between 1 and 1330.');
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<{ kural: KuralItem }>(`/api/kurals/${kuralNumber}`);
      setKural(res.kural);
    } catch (err) {
      setError(err instanceof ApiError ? errorKey(err.message) : 'Unable to load this Kural.');
    } finally {
      setLoading(false);
    }
  }, [kuralNumber]);

  useEffect(() => {
    void loadKural();
  }, [loadKural]);

  return (
    <OolaichuvadiPage
      eyebrow={t("Library Reading View")}
      title={kural ? `${t('குறள்')} ${kural.number}` : t('திருக்குறள்')}
      subtitle={kural ? `${kural.section.nameTa} · ${t('அதிகாரம்')} ${kural.chapter.number}: ${kural.chapter.nameTa}` : undefined}
      maxWidth="reading"
      action={
        <Link
          href="/library"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-manuscript-dark border border-manuscript-border bg-manuscript-card hover:bg-manuscript-surface px-3 py-2 rounded-sm"
        >
          <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
          {t("Back to Index")}
        </Link>
      }
    >
      {loading ? <ManuscriptLoading /> : null}
      {error ? <ManuscriptError message={t(error)} onRetry={() => void loadKural()} /> : null}

      {kural ? (
        <div className="space-y-6">
          <PalmLeafCard variant="surface" withBindingHoles>
            <KuralVerse kural={kural} />

            <ManuscriptDivider />

            <CommentarySection explanations={kural.explanations} />

            <ManuscriptDivider />

            <p className="text-center text-xs text-manuscript-muted">
              {t("Viewing Kurals in the library does not automatically mark them as read or affect your daily streak.")}
            </p>
          </PalmLeafCard>

          <nav
            aria-label={t("Kural pagination")}
            className="flex items-center justify-between gap-3"
          >
            {kural.prevKural ? (
              <Link
                href={`/library/${kural.prevKural}`}
                className="inline-flex items-center gap-2 rounded-sm border border-manuscript-border bg-manuscript-card hover:bg-manuscript-surface px-4 py-2.5 text-sm font-medium text-manuscript-ink"
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                {t("குறள்")} {kural.prevKural}
              </Link>
            ) : <span />}

            {kural.nextKural ? (
              <Link
                href={`/library/${kural.nextKural}`}
                className="inline-flex items-center gap-2 rounded-sm border border-manuscript-border bg-manuscript-card hover:bg-manuscript-surface px-4 py-2.5 text-sm font-medium text-manuscript-ink"
              >
                {t("குறள்")} {kural.nextKural}
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            ) : <span />}
          </nav>
        </div>
      ) : null}
    </OolaichuvadiPage>
  );
}
