'use client';


import { useI18n } from '@/i18n';
import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Award, CheckCircle2, Clock, Flame, Loader2, Users } from 'lucide-react';
import { ApiError, apiFetch } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import type { TodayReadingResponse, KuralItem } from '@/lib/types';
import {
  DailyReadingCard,
  ManuscriptDivider,
  ManuscriptError,
  ManuscriptLoading,
  OolaichuvadiPage,
  PalmLeafCard,
  KuralVerse,
  CommentarySection,
  ReadingProgress
} from '@/components/oolaichuvadi';

export default function HomePage() {
  const { t, formatDate, errorKey } = useI18n();
  const { user, loading: authLoading, refresh: refreshAuth } = useAuth();
  const [data, setData] = useState<TodayReadingResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submittingId, setSubmittingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [featured, setFeatured] = useState<KuralItem | null>(null);
  useEffect(() => {
    if (authLoading || user) return;
    let active = true;
    apiFetch<{kural: KuralItem}>('/api/kurals/featured').then(result => {
      if (active) setFeatured(result.kural);
    }).catch(() => {});
    return () => { active = false; };
  }, [authLoading, user]);

  const loadToday = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await apiFetch<TodayReadingResponse>('/api/kurals/today');
      setData(response);
    } catch (err) {
      setError(err instanceof ApiError ? errorKey(err.message) : t("Unable to load today’s Kural."));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!authLoading && user) {
      void loadToday();
    }
  }, [authLoading, user, loadToday]);

  async function handleMarkAsRead(assignmentId: string) {
    setSubmittingId(assignmentId);
    setFeedback(null);
    setError(null);
    try {
      await apiFetch('/api/readings/complete', {
        method: 'POST',
        body: JSON.stringify({ assignmentId })
      });
      await Promise.all([loadToday(), refreshAuth()]);
      setFeedback("Reading recorded with gratitude.");
    } catch (err) {
      setError(err instanceof ApiError ? errorKey(err.message) : t("Could not save your reading."));
    } finally {
      setSubmittingId(null);
    }
  }

  if (authLoading) {
    return (
      <OolaichuvadiPage maxWidth="reading">
        <ManuscriptLoading />
      </OolaichuvadiPage>
    );
  }

  if (!user) {
    return (
      <OolaichuvadiPage maxWidth="reading">
        <PalmLeafCard variant="surface" withBindingHoles className="text-center space-y-6 py-10 sm:py-14">
          <p className="text-xs font-medium uppercase tracking-[0.16em] text-manuscript-accent">
            {t("Thirukkural Digital Reading Companion")}
          </p>
          <h1 className="font-serif text-3xl sm:text-4xl font-semibold text-manuscript-ink leading-[1.45]">
            {t("திருக்குறள் · ஓலைச்சுவடி")}
          </h1>
          <p className="font-serif text-base sm:text-lg text-manuscript-dark">
            {t("One Kural. Every Day. Read Together. Grow Together.")}
          </p>

          <ManuscriptDivider />

          <p className="text-sm sm:text-base text-manuscript-muted max-w-lg mx-auto leading-[1.85]">
            {t("A calm digital home for reading all 1,330 Thirukkural couplets one day at a time, accompanied strictly by")} <span className="text-manuscript-ink font-medium" lang="ta">பரிமேலழகர் உரை</span>{' '}
            <span className="text-manuscript-ink font-medium">மணக்குடவர் உரை</span> {t("— individually or inside private reading circles with family and loved ones.")}
          </p>

          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <Link
              href="/register"
              className="px-6 py-3 text-sm font-medium rounded-sm bg-manuscript-accent hover:bg-manuscript-dark text-manuscript-surface border border-manuscript-dark transition-colors"
            >
              {t("Start Day 1 · Kural 1")}
            </Link>
            <Link
              href="/login"
              className="px-6 py-3 text-sm font-medium rounded-sm border border-manuscript-border bg-manuscript-bg hover:bg-manuscript-card text-manuscript-ink transition-colors"
            >
              {t("Sign In")}
            </Link>
            <Link
              href="/library"
              className="px-6 py-3 text-sm font-medium rounded-sm border border-manuscript-border/70 text-manuscript-muted hover:text-manuscript-ink transition-colors"
            >
              {t("Browse Library")}
            </Link>
          </div>

          <ManuscriptDivider />

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-left text-xs text-manuscript-muted pt-1">
            <div className="p-3 rounded-sm border border-manuscript-border/60 bg-manuscript-bg/50">
              <p className="font-serif text-sm font-semibold text-manuscript-ink mb-1">அறத்துப்பால்</p>
              <p>{t("Virtue · 38 chapters · 380 Kurals")}</p>
            </div>
            <div className="p-3 rounded-sm border border-manuscript-border/60 bg-manuscript-bg/50">
              <p className="font-serif text-sm font-semibold text-manuscript-ink mb-1">பொருட்பால்</p>
              <p>{t("Wealth · 70 chapters · 700 Kurals")}</p>
            </div>
            <div className="p-3 rounded-sm border border-manuscript-border/60 bg-manuscript-bg/50">
              <p className="font-serif text-sm font-semibold text-manuscript-ink mb-1">காமத்துப்பால்</p>
              <p>{t("Love · 25 chapters · 250 Kurals")}</p>
            </div>
          </div>
        </PalmLeafCard>
        {featured && <PalmLeafCard variant="surface" withBindingHoles className="mt-6 space-y-5">
          <h2 className="font-serif text-xl font-semibold">{t('Daily Reading')}</h2>
          <KuralVerse kural={featured}/>
          <ManuscriptDivider/>
          <CommentarySection explanations={featured.explanations}/>
        </PalmLeafCard>}
      </OolaichuvadiPage>
    );
  }

  return (
    <OolaichuvadiPage
      eyebrow={t('Today · {date}', {date: data ? formatDate(data.todayDate) : t('Daily Reading')})}
      title={t("இன்றைய குறள்")}
      subtitle={t("One Kural. Every Day. Read Together. Grow Together.")}
      maxWidth="reading"
    >
      {loading && !data ? <ManuscriptLoading /> : null}
      {error ? <ManuscriptError message={t(error)} onRetry={() => void loadToday()} /> : null}

      {feedback ? (
        <div
          role="status"
          className="mb-5 rounded-sm border border-manuscript-border bg-manuscript-card px-4 py-3 text-sm text-manuscript-dark flex items-center gap-2"
        >
          <CheckCircle2 className="h-4 w-4 text-manuscript-accent shrink-0" aria-hidden="true" />
          <span>{t(feedback)}</span>
        </div>
      ) : null}

      {data ? (
        <div className="space-y-6">
          {/* Compact streak & journey summary bar */}
          <PalmLeafCard variant="card" className="py-4 px-5">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-4">
              <div>
                <p className="text-[11px] uppercase tracking-[0.08em] text-manuscript-muted">
                  {t("Current Streak")}
                </p>
                <p className="mt-0.5 font-serif text-xl font-semibold text-manuscript-ink inline-flex items-center gap-1.5 tabular-nums">
                  <Flame className="h-4 w-4 text-manuscript-accent" aria-hidden="true" />
                  {data.streak.currentStreak} {data.streak.currentStreak === 1 ? t("day") : t("days")}
                </p>
              </div>
              <div>
                <p className="text-[11px] uppercase tracking-[0.08em] text-manuscript-muted">
                  {t("Longest Streak")}
                </p>
                <p className="mt-0.5 font-serif text-xl font-semibold text-manuscript-ink tabular-nums">
                  {data.streak.longestStreak} {data.streak.longestStreak === 1 ? t("day") : t("days")}
                </p>
              </div>
              <div>
                <p className="text-[11px] uppercase tracking-[0.08em] text-manuscript-muted">
                  {t("Completed")}
                </p>
                <p className="mt-0.5 font-serif text-xl font-semibold text-manuscript-ink tabular-nums">
                  {data.streak.totalCompleted} / 1,330
                </p>
              </div>
              <div>
                <p className="text-[11px] uppercase tracking-[0.08em] text-manuscript-muted">
                  {t("Pending")}
                </p>
                <p className="mt-0.5 font-serif text-xl font-semibold text-manuscript-ink tabular-nums inline-flex items-center gap-1.5">
                  <Clock className="h-4 w-4 text-manuscript-accent" aria-hidden="true" />
                  {data.pendingReadings.length}
                </p>
              </div>
            </div>
            <ReadingProgress
              completed={data.streak.totalCompleted}
              total={1330}
              label={t("Journey Progress")}
            />
          </PalmLeafCard>

          {/* Journey completed or Today's Daily Kural */}
          {data.journeyCompleted ? (
            <PalmLeafCard variant="surface" withBindingHoles className="text-center py-10 space-y-4">
              <Award className="h-8 w-8 text-manuscript-accent mx-auto" aria-hidden="true" />
              <h2 className="font-serif text-2xl font-semibold text-manuscript-ink">
                {t('All 1,330 Kurals Completed')}
              </h2>
              <p className="text-sm text-manuscript-muted max-w-md mx-auto leading-relaxed">
                {t("Your sequential journey through அறத்துப்பால், பொருட்பால், and காமத்துப்பால் is complete. The journey does not restart automatically. Revisit any couplet anytime in the Library or History.")}
              </p>
              <div className="flex flex-wrap justify-center gap-3 pt-2">
                <Link
                  href="/history"
                  className="px-5 py-2.5 text-sm font-medium rounded-sm border border-manuscript-dark bg-manuscript-accent text-manuscript-surface hover:bg-manuscript-dark"
                >
                  {t("View Reading History")}
                </Link>
                <Link
                  href="/library"
                  className="px-5 py-2.5 text-sm font-medium rounded-sm border border-manuscript-border bg-manuscript-bg text-manuscript-ink hover:bg-manuscript-card"
                >
                  {t("Open Library")}
                </Link>
              </div>
            </PalmLeafCard>
          ) : data.assignment ? (
            <DailyReadingCard
              dayNumber={data.assignment.dayNumber}
              assignedDate={data.assignment.assignedDate}
              kural={data.assignment.kural}
              completed={data.assignment.completed}
              completedAt={data.assignment.completedAt}
              submitting={submittingId === data.assignment.id}
              onMarkAsRead={() => void handleMarkAsRead(data.assignment!.id)}
            />
          ) : (
            <PalmLeafCard variant="surface" className="py-10 text-center space-y-3">
              <h2 className="font-serif text-xl font-semibold text-manuscript-ink">
                {t("Day 1,330 Reached")}
              </h2>
              <p className="text-sm text-manuscript-muted max-w-md mx-auto">
                {t("All 1,330 daily assignments have been issued. Complete any remaining pending readings below to finish your journey.")}
              </p>
            </PalmLeafCard>
          )}

          {/* Pending Missed Readings */}
          {data.pendingReadings.length > 0 ? (
            <PalmLeafCard variant="card" className="space-y-4">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div>
                  <h2 className="font-serif text-xl font-semibold text-manuscript-ink">
                    {t("Pending Readings · விடுபட்ட குறள்கள்")}
                  </h2>
                  <p className="text-xs text-manuscript-muted mt-0.5">
                    {t("Completing missed readings preserves your full history without altering today's assignment or restoring a past broken streak.")}
                  </p>
                </div>
                <span className="text-xs font-medium text-manuscript-accent">
                  {data.pendingReadings.length} {t("pending")}
                </span>
              </div>

              <ul className="divide-y divide-manuscript-border/60 border-t border-manuscript-border/60">
                {data.pendingReadings.map((item) => (
                  <li
                    key={item.assignmentId}
                    className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <Link
                        href={`/library/${item.kuralNumber}`}
                        className="font-serif text-base font-semibold text-manuscript-ink hover:text-manuscript-accent"
                      >
                        {t("குறள்")} {item.kuralNumber} · {item.chapter.nameTa}
                      </Link>
                      <p className="text-xs text-manuscript-muted mt-0.5">
                        {item.section.nameTa} {t("· Assigned")} {formatDate(item.assignedDate)}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={submittingId === item.assignmentId}
                      onClick={() => void handleMarkAsRead(item.assignmentId)}
                      className="shrink-0 inline-flex items-center justify-center gap-1.5 rounded-sm border border-manuscript-dark bg-manuscript-surface hover:bg-manuscript-accent hover:text-manuscript-surface text-manuscript-ink px-3.5 py-2 text-xs font-medium transition-colors cursor-pointer disabled:opacity-60"
                    >
                      {submittingId === item.assignmentId ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                      ) : (
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      {t("Mark as Read")}
                    </button>
                  </li>
                ))}
              </ul>
            </PalmLeafCard>
          ) : null}

          {/* Quiet invitation to read together */}
          <PalmLeafCard variant="card" className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 py-4 px-5">
            <div className="flex items-start gap-3">
              <Users className="h-5 w-5 text-manuscript-accent shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <h2 className="font-serif text-base font-semibold text-manuscript-ink">
                  {t("Read with Your Loved Ones")}
                </h2>
                <p className="text-xs text-manuscript-muted mt-0.5">
                  {t("Start a private reading circle of up to 10 members with its own shared daily Kural.")}
                </p>
              </div>
            </div>
            <Link
              href="/together"
              className="shrink-0 text-xs font-medium px-4 py-2 rounded-sm border border-manuscript-border bg-manuscript-surface hover:bg-manuscript-bg text-manuscript-ink text-center"
            >
              {t("Open Circles")}
            </Link>
          </PalmLeafCard>
        </div>
      ) : null}
    </OolaichuvadiPage>
  );
}
