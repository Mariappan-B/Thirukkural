'use client';

import { useI18n } from '@/i18n';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  BookOpen,
  CheckCircle2,
  Clock,
  Loader2,
  Lock
} from 'lucide-react';
import { ApiError, apiFetch } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import type { ChapterJourneyResponse, ChapterKuralItem } from '@/lib/types';
import {
  CommentarySection,
  KuralVerse,
  ManuscriptDivider,
  ManuscriptError,
  ManuscriptLoading,
  OolaichuvadiPage,
  PalmLeafCard,
  ReadingProgress,
  SignInPrompt
} from '@/components/oolaichuvadi';

export default function ChapterJourneyPage() {
  const { t, formatDate, errorKey } = useI18n();
  const params = useParams<{ chapter: string }>();
  const { user, loading: authLoading } = useAuth();
  const chapterNumber = Number(params.chapter);

  const [data, setData] = useState<ChapterJourneyResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submittingId, setSubmittingId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const [celebrated, setCelebrated] = useState(false);

  const loadChapter = useCallback(async () => {
    if (!Number.isInteger(chapterNumber) || chapterNumber < 1 || chapterNumber > 133) {
      setError('Chapter number must be between 1 and 133.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const result = await apiFetch<ChapterJourneyResponse>(
        `/api/journey/chapters/${chapterNumber}`
      );
      setData(result);
    } catch (err) {
      setError(
        err instanceof ApiError ? errorKey(err.message) : 'Could not load this chapter.'
      );
    } finally {
      setLoading(false);
    }
  }, [chapterNumber]);

  useEffect(() => {
    if (!authLoading && user) {
      void loadChapter();
    }
  }, [authLoading, user, loadChapter]);

  const nextChapterNumber = useMemo(() => {
    if (!data || data.chapter.number >= 133) return null;
    return data.chapter.number + 1;
  }, [data]);

  async function handleComplete(kural: ChapterKuralItem) {
    if (!kural.reading.assignmentId) return;
    setSubmittingId(kural.reading.assignmentId);
    setActionError(null);
    setActionSuccess(null);
    try {
      await apiFetch('/api/readings/complete', {
        method: 'POST',
        body: JSON.stringify({ assignmentId: kural.reading.assignmentId })
      });
      const wasCompletedChapter =
        data?.chapter.completedKurals === data?.chapter.totalKurals;
      await loadChapter();
      setActionSuccess('Reading recorded. Your learning journey has been updated.');
      if (data && data.chapter.completedKurals + 1 >= data.chapter.totalKurals && !wasCompletedChapter) {
        setCelebrated(true);
      }
    } catch (err) {
      setActionError(
        err instanceof ApiError ? errorKey(err.message) : 'Could not save your reading.'
      );
    } finally {
      setSubmittingId(null);
    }
  }

  return (
    <OolaichuvadiPage
      eyebrow={t('Learning Journey')}
      title={
        data
          ? t('அதிகாரம் {number} · {name}', {
              number: data.chapter.number,
              name: data.chapter.nameTa
            })
          : t('Chapter')
      }
      subtitle={
        data
          ? `${data.chapter.section?.nameTa ?? ''} · ${data.chapter.nameEn}`
          : undefined
      }
      maxWidth="reading"
      action={
        <Link
          href="/journey"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-manuscript-dark border border-manuscript-border bg-manuscript-card hover:bg-manuscript-surface px-3 py-2 rounded-sm"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          {t('Back to Learning Journey')}
        </Link>
      }
    >
      {authLoading ? (
        <ManuscriptLoading />
      ) : !user ? (
        <SignInPrompt feature={t('your learning journey')} />
      ) : loading && !data ? (
        <ManuscriptLoading label={t('Loading chapter…')} />
      ) : error ? (
        <ManuscriptError message={t(error)} onRetry={() => void loadChapter()} />
      ) : data ? (
        <div className="space-y-6">
          <PalmLeafCard variant="card" className="space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-[11px] uppercase tracking-[0.12em] text-manuscript-accent">
                  {t('Chapter {number} of 133', { number: data.chapter.number })} ·{' '}
                  {t('Kurals {start}–{end}', {
                    start: data.chapter.startKural,
                    end: data.chapter.endKural
                  })}
                </p>
                <h2 lang="ta" className="font-serif text-2xl sm:text-3xl font-semibold text-manuscript-ink">
                  {data.chapter.nameTa}
                </h2>
                <p className="text-sm text-manuscript-muted">{data.chapter.nameEn}</p>
              </div>
              <span
                className={`inline-flex items-center gap-1.5 rounded-sm px-2.5 py-1 text-xs font-medium border ${
                  data.chapter.status === 'COMPLETED'
                    ? 'border-manuscript-dark bg-manuscript-accent text-manuscript-surface'
                    : data.chapter.status === 'CURRENT'
                      ? 'border-manuscript-dark bg-manuscript-surface text-manuscript-dark'
                      : data.chapter.status === 'AVAILABLE'
                        ? 'border-manuscript-border bg-manuscript-surface text-manuscript-ink'
                        : 'border-dashed border-manuscript-border bg-manuscript-bg/50 text-manuscript-muted'
                }`}
              >
                {data.chapter.status === 'LOCKED' ? (
                  <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                ) : data.chapter.status === 'COMPLETED' ? (
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                ) : data.chapter.status === 'CURRENT' ? (
                  <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                {data.chapter.status === 'COMPLETED'
                  ? t('Completed')
                  : data.chapter.status === 'CURRENT'
                    ? t('Current')
                    : data.chapter.status === 'AVAILABLE'
                      ? t('Available')
                      : t('Locked')}
              </span>
            </div>

            <ReadingProgress
              completed={data.chapter.completedKurals}
              total={data.chapter.totalKurals}
              label={t('{done} / {total} Kurals completed', {
                done: data.chapter.completedKurals,
                total: data.chapter.totalKurals
              })}
            />

            {data.chapter.status === 'LOCKED' && data.chapter.unlocksOn ? (
              <p className="inline-flex items-center gap-1.5 text-xs text-manuscript-muted">
                <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                {t('This chapter enters your daily journey on {date}. You may read ahead, and it can be completed once assigned.', {
                  date: formatDate(data.chapter.unlocksOn)
                })}
              </p>
            ) : null}
            {data.chapter.status === 'COMPLETED' && data.chapter.completedDate ? (
              <p className="text-xs text-manuscript-muted">
                {t('Chapter completed on {date}', { date: formatDate(data.chapter.completedDate) })}
              </p>
            ) : null}
          </PalmLeafCard>

          {celebrated ? (
            <div
              role="status"
              className="flex items-start gap-3 rounded-sm border border-manuscript-accent bg-manuscript-bg px-4 py-3 text-sm text-manuscript-dark"
            >
              <Award className="h-5 w-5 text-manuscript-accent shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <p className="font-serif font-semibold">{t('Chapter completed')}</p>
                <p className="text-xs mt-0.5">
                  {t('You have read all 10 Kurals in {name}. Your learning map has been updated.', {
                    name: data.chapter.nameTa
                  })}
                </p>
              </div>
            </div>
          ) : null}

          {actionError ? (
            <div role="alert" className="rounded-sm border border-manuscript-dark bg-manuscript-card px-4 py-3 text-sm text-manuscript-dark">
              {t(actionError)}
            </div>
          ) : null}
          {actionSuccess ? (
            <div role="status" className="rounded-sm border border-manuscript-border bg-manuscript-card px-4 py-3 text-sm text-manuscript-dark flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-manuscript-accent" aria-hidden="true" />
              <span>{t(actionSuccess)}</span>
            </div>
          ) : null}

          <div className="space-y-6">
            {data.kurals.map((kural, index) => (
              <PalmLeafCard key={kural.number} variant="surface" withBindingHoles className="space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-manuscript-muted">
                  <span className="font-medium uppercase tracking-[0.1em] text-manuscript-accent">
                    {t('Kural {number} of {total}', {
                      number: index + 1,
                      total: data.chapter.totalKurals
                    })}
                  </span>
                  {kural.reading.isToday ? (
                    <span className="inline-flex items-center gap-1 rounded-sm border border-manuscript-border bg-manuscript-card px-2 py-0.5 text-[11px] font-medium text-manuscript-dark">
                      {t('Today')}
                    </span>
                  ) : null}
                </div>

                <KuralVerse kural={kural} />

                <ManuscriptDivider />

                <CommentarySection explanations={kural.explanations} />

                <div className="border-t border-manuscript-border/50 pt-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                  {kural.reading.completed ? (
                    <span className="inline-flex items-center gap-2 rounded-sm border border-manuscript-border bg-manuscript-card px-3 py-2 text-xs font-medium text-manuscript-dark">
                      <CheckCircle2 className="h-4 w-4 text-manuscript-accent" aria-hidden="true" />
                      {kural.reading.wasOnTime
                        ? t('Completed on {date}', { date: formatDate(kural.reading.completedDate) })
                        : t('Recovered on {date}', { date: formatDate(kural.reading.completedDate) })}
                    </span>
                  ) : kural.reading.canComplete ? (
                    <button
                      type="button"
                      disabled={submittingId === kural.reading.assignmentId}
                      onClick={() => void handleComplete(kural)}
                      className="inline-flex items-center justify-center gap-2 rounded-sm border border-manuscript-dark bg-manuscript-accent hover:bg-manuscript-dark px-4 py-2 text-xs font-medium text-manuscript-surface cursor-pointer disabled:opacity-60"
                    >
                      {submittingId === kural.reading.assignmentId ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                      ) : (
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      {submittingId === kural.reading.assignmentId
                        ? t('Saving…')
                        : kural.reading.isToday
                          ? t('Mark as Read')
                          : t('Recover this reading')}
                    </button>
                  ) : (
                    <span className="inline-flex items-center gap-2 text-xs text-manuscript-muted">
                      <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                      {kural.reading.isAssigned
                        ? t('Reading recorded')
                        : t('This Kural will unlock on its scheduled day.')}
                    </span>
                  )}

                  <Link
                    href={`/library/${kural.number}`}
                    className="inline-flex items-center gap-1 text-xs font-medium text-manuscript-accent hover:text-manuscript-dark underline underline-offset-4"
                  >
                    {t('Open in Library')}
                  </Link>
                </div>
              </PalmLeafCard>
            ))}
          </div>

          <div className="flex items-center justify-between gap-3 pt-2">
            {data.chapter.number > 1 ? (
              <Link
                href={`/journey/${data.chapter.number - 1}`}
                className="inline-flex items-center gap-1.5 rounded-sm border border-manuscript-border bg-manuscript-card hover:bg-manuscript-surface px-3 py-2 text-xs font-medium text-manuscript-dark"
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                {t('Previous chapter')}
              </Link>
            ) : <span />}
            {nextChapterNumber ? (
              <Link
                href={`/journey/${nextChapterNumber}`}
                className="inline-flex items-center gap-1.5 rounded-sm border border-manuscript-border bg-manuscript-card hover:bg-manuscript-surface px-3 py-2 text-xs font-medium text-manuscript-dark"
              >
                {t('Next chapter')}
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            ) : null}
          </div>
        </div>
      ) : null}
    </OolaichuvadiPage>
  );
}
