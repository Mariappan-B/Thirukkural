'use client';

import { useI18n } from '@/i18n';
import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Award,
  BookOpen,
  CheckCircle2,
  Clock,
  Flame,
  Loader2,
  Map as MapIcon,
  ShieldCheck,
  UserPlus,
  Users
} from 'lucide-react';
import { ApiError, apiFetch } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import type { TodayReadingResponse, KuralItem } from '@/lib/types';
import {
  AppShell,
  AuthForm,
  DailyReadingCard,
  KuralVerse,
  LogoMark,
  ManuscriptDivider,
  ManuscriptError,
  ManuscriptLoading,
  OolaichuvadiPage,
  PalmLeafCard,
  ReadingProgress
} from '@/components/oolaichuvadi';

const LANDING_LANGUAGES = [
  { code: 'ta', label: 'தமிழ்' },
  { code: 'en', label: 'English' },
  { code: 'tl', label: 'Tanglish' }
] as const;

function LandingLanguageChoice() {
  const { t, language, setLanguage } = useI18n();
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="text-[11px] uppercase tracking-[0.14em] text-manuscript-muted">
        {t('Language')}
      </span>
      <div
        role="group"
        aria-label={t('Language')}
        className="inline-flex items-center rounded-sm border border-manuscript-border/80 bg-manuscript-surface/50 p-0.5"
      >
        {LANDING_LANGUAGES.map((option) => {
          const active = language === option.code;
          return (
            <button
              key={option.code}
              type="button"
              aria-pressed={active}
              onClick={() => void setLanguage(option.code)}
              className={`rounded-sm px-2.5 py-1 text-xs transition-colors cursor-pointer ${
                active
                  ? 'bg-manuscript-accent text-manuscript-surface'
                  : 'text-manuscript-muted hover:text-manuscript-ink'
              }`}
            >
              {option.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function GuestLanding() {
  const { t } = useI18n();
  const [featured, setFeatured] = useState<KuralItem | null>(null);
  const [featuredLoading, setFeaturedLoading] = useState(true);

  useEffect(() => {
    let active = true;
    apiFetch<{ kural: KuralItem }>('/api/kurals/featured')
      .then((result) => {
        if (active) setFeatured(result.kural);
      })
      .catch(() => {
        if (active) setFeatured(null);
      })
      .finally(() => {
        if (active) setFeaturedLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const sectionBand = [
    {
      number: '01',
      ta: 'அறத்துப்பால்',
      en: t('Virtue'),
      meta: t('Virtue · 38 chapters · 380 Kurals'),
      note: t('The ordered life: virtue, home, ascetic discipline and destiny.')
    },
    {
      number: '02',
      ta: 'பொருட்பால்',
      en: t('Wealth'),
      meta: t('Wealth · 70 chapters · 700 Kurals'),
      note: t('The worldly life: kingship, friendship, counsel and conduct.')
    },
    {
      number: '03',
      ta: 'காமத்துப்பால்',
      en: t('Love'),
      meta: t('Love · 25 chapters · 250 Kurals'),
      note: t('The life of love: union, longing and the bond between two hearts.')
    }
  ];

  const practice = [
    {
      icon: BookOpen,
      title: t('A Kural each day'),
      body: t('One assigned couplet for each calendar day, accompanied by classical commentaries.')
    },
    {
      icon: MapIcon,
      title: t('A learning journey'),
      body: t('Walk through all 133 chapters in order, ten Kurals at a time, along a path shaped by your real reading.')
    },
    {
      icon: Flame,
      title: t('Gentle consistency'),
      body: t('A visual reading calendar and a simple streak that honours every day you return.')
    },
    {
      icon: Users,
      title: t('Private circles'),
      body: t('Share one daily Kural with up to 10 family members or close friends — no public feed.')
    }
  ];

  const principles = [
    {
      icon: BookOpen,
      title: t('Authentic Kural, kept whole'),
      body: t('Every couplet is presented in its original Tamil, in two lines — four words and three — without rewriting the text.')
    },
    {
      icon: MapIcon,
      title: t('Classical commentaries'),
      body: t('Parimelazhagar and Manakkudavar commentaries are shown only from authorised, attributed sources.')
    },
    {
      icon: ShieldCheck,
      title: t('Private by design'),
      body: t('No public profile, followers, or social feed. Your reading ledger belongs to you.')
    }
  ];

  return (
    <AppShell>
      <div className="mx-auto w-full max-w-6xl px-4 sm:px-6">
        {/* Hero: platform purpose on the left, sign-in immediately visible on the right.
            On mobile the logo + introduction come first and the login card follows directly. */}
        <section className="grid grid-cols-1 items-start gap-8 py-6 sm:py-10 lg:grid-cols-[1.05fr_0.95fr] lg:gap-12 lg:py-12">
          <div className="space-y-6 lg:pt-3">
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-3">
                <LogoMark size="xl" />
                <p className="manuscript-eyebrow flex items-center gap-2.5">
                  <span aria-hidden="true" className="h-px w-7 bg-manuscript-accent/70" />
                  {t('Thirukkural Digital Reading Companion')}
                </p>
              </div>
              <h1 className="font-serif text-[2.75rem] leading-[1.15] sm:text-6xl font-semibold tracking-[-0.015em] text-manuscript-ink">
                {t('திருக்குறள்')}
              </h1>
              <p className="font-serif text-xl sm:text-[1.65rem] leading-[1.5] text-manuscript-dark">
                {t('One Kural. Every Day. Read Together. Grow Together.')}
              </p>
              <p className="max-w-xl text-sm sm:text-base leading-[1.9] text-manuscript-muted">
                {t('A calm digital home for reading all 1,330 Thirukkural couplets, one day at a time, with classical commentaries and private reading circles.')}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <Link href="/register" className="btn btn-primary px-6 py-3">
                <UserPlus className="h-4 w-4" aria-hidden="true" />
                {t('Start Day 1 · Kural 1')}
              </Link>
              <a href="#signin" className="btn btn-secondary px-6 py-3">
                {t('Sign In')}
              </a>
            </div>

            <div className="flex flex-wrap items-center gap-x-5 gap-y-3 pt-1">
              <LandingLanguageChoice />
              <span className="hidden sm:inline h-4 w-px bg-manuscript-border/70" aria-hidden="true" />
              <span className="text-[11px] uppercase tracking-[0.13em] text-manuscript-muted">
                {t('1,330 Kurals · 133 chapters · 3 sections')}
              </span>
            </div>
          </div>

          <div id="signin" className="w-full scroll-mt-24">
            <PalmLeafCard variant="surface" withBindingHoles>
              <AuthForm mode="login" embedded />
            </PalmLeafCard>
          </div>
        </section>

        {/* Featured Kural leaf */}
        <section
          id="today"
          aria-labelledby="landing-today-heading"
          className="scroll-mt-24 border-t border-manuscript-border/50 py-10 sm:py-14"
        >
          <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-[1.05fr_0.95fr] lg:gap-14">
            <div className="max-w-xl space-y-4">
              <p className="manuscript-eyebrow">{t('The Manuscript')}</p>
              <h2
                id="landing-today-heading"
                className="font-serif text-2xl sm:text-[2rem] font-semibold leading-[1.4] text-manuscript-ink"
              >
                {t('A Kural to begin')}
              </h2>
              <p className="text-sm sm:text-[15px] leading-[1.9] text-manuscript-muted">
                {t('The daily Kural is read from the library. Open a chapter or search for any Kural.')}
              </p>
              <p className="text-xs uppercase tracking-[0.13em] text-manuscript-muted">
                {t('1,330 Kurals · 133 chapters · 3 sections')}
              </p>
            </div>

            <PalmLeafCard variant="surface" withBindingHoles className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="manuscript-eyebrow">{t('திருக்குறள்')}</p>
                {featured ? (
                  <span className="text-[11px] text-manuscript-muted tabular-nums">
                    {t("Today's Kural {number}", { number: featured.number })}
                  </span>
                ) : null}
              </div>

              {featuredLoading ? (
                <div className="py-10 text-center">
                  <Loader2 className="h-5 w-5 animate-spin text-manuscript-accent mx-auto" aria-hidden="true" />
                  <p className="mt-3 text-sm text-manuscript-muted">{t('Opening the manuscript…')}</p>
                </div>
              ) : featured ? (
                <>
                  <KuralVerse kural={featured} compact />
                  <ManuscriptDivider className="my-2" />
                  <div className="flex justify-center">
                    <a href="#signin" className="btn btn-secondary btn-sm">
                      {t('Sign In')}
                    </a>
                  </div>
                </>
              ) : (
                <div className="py-8 text-center space-y-3">
                  <p className="text-sm text-manuscript-muted leading-relaxed">
                    {t('The daily Kural is read from the library. Open a chapter or search for any Kural.')}
                  </p>
                  <a href="#signin" className="btn btn-secondary btn-sm">
                    {t('Sign In')}
                  </a>
                </div>
              )}
            </PalmLeafCard>
          </div>
        </section>

        {/* The manuscript & three divisions */}
        <section
          id="manuscript"
          aria-labelledby="landing-manuscript-heading"
          className="scroll-mt-24 space-y-8 border-t border-manuscript-border/50 pt-10 sm:pt-14"
        >
          <div className="max-w-2xl space-y-3">
            <p className="manuscript-eyebrow">{t('The Manuscript')}</p>
            <h2
              id="landing-manuscript-heading"
              className="font-serif text-2xl sm:text-[2rem] font-semibold leading-[1.4] text-manuscript-ink"
            >
              {t('1,330 couplets. Three divisions. One way of life.')}
            </h2>
            <p className="text-sm sm:text-[15px] leading-[1.9] text-manuscript-muted">
              {t('Composed by Thiruvalluvar, the Thirukkural gathers the whole of human conduct into 133 chapters of ten couplets each — a scripture of virtue, wealth and love for every household.')}
            </p>
          </div>

          <div className="grid grid-cols-1 gap-px overflow-hidden rounded-sm border border-manuscript-border/70 bg-manuscript-border/60 md:grid-cols-3">
            {sectionBand.map((item) => (
              <div key={item.number} className="flex flex-col gap-3 bg-manuscript-surface/70 p-5 sm:p-6">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="manuscript-index-number">{item.number}</span>
                  <span className="text-[11px] uppercase tracking-[0.14em] text-manuscript-muted">
                    {item.en}
                  </span>
                </div>
                <h3 lang="ta" className="font-serif text-2xl font-semibold text-manuscript-ink">
                  {item.ta}
                </h3>
                <p className="text-xs font-medium tracking-wide text-manuscript-accent">{item.meta}</p>
                <p className="text-sm leading-[1.8] text-manuscript-muted">{item.note}</p>
              </div>
            ))}
          </div>
        </section>

        {/* How reading unfolds */}
        <section aria-labelledby="landing-practice-heading" className="space-y-8 border-t border-manuscript-border/50 pt-10 sm:pt-14">
          <div className="max-w-2xl space-y-3">
            <p className="manuscript-eyebrow">{t('A daily practice')}</p>
            <h2
              id="landing-practice-heading"
              className="font-serif text-2xl sm:text-[2rem] font-semibold leading-[1.4] text-manuscript-ink"
            >
              {t('One couplet at a time, at your own pace.')}
            </h2>
          </div>

          <div className="grid grid-cols-1 gap-x-10 gap-y-7 sm:grid-cols-2">
            {practice.map((item, index) => {
              const Icon = item.icon;
              return (
                <div key={item.title} className="flex items-start gap-4">
                  <div className="flex flex-col items-center gap-2 pt-0.5">
                    <span className="manuscript-index-number">{String(index + 1).padStart(2, '0')}</span>
                    <Icon className="h-4 w-4 text-manuscript-accent" aria-hidden="true" />
                  </div>
                  <div className="space-y-1.5 border-l border-manuscript-border/50 pl-4">
                    <h3 className="font-serif text-lg font-semibold text-manuscript-ink">{item.title}</h3>
                    <p className="text-sm leading-[1.85] text-manuscript-muted">{item.body}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Authentic Kural & privacy principles */}
        <section aria-labelledby="landing-principles-heading" className="my-10 sm:my-14 rounded-sm border-y border-manuscript-border/60 bg-manuscript-surface/35 px-5 py-8 sm:px-8 sm:py-10">
          <div className="mb-7 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="manuscript-eyebrow mb-2">{t('Why this companion')}</p>
              <h2
                id="landing-principles-heading"
                className="font-serif text-2xl sm:text-[1.75rem] font-semibold text-manuscript-ink"
              >
                {t('Faithful to the text. Quiet by design.')}
              </h2>
            </div>
            <span className="hidden sm:inline-flex items-center gap-2 text-[11px] uppercase tracking-[0.13em] text-manuscript-muted">
              <Award className="h-3.5 w-3.5 text-manuscript-accent" aria-hidden="true" />
              {t('Thirukkural · Oolaichuvadi')}
            </span>
          </div>
          <div className="grid grid-cols-1 gap-7 md:grid-cols-3">
            {principles.map((item) => {
              const Icon = item.icon;
              return (
                <div key={item.title} className="space-y-2.5">
                  <Icon className="h-4 w-4 text-manuscript-accent" aria-hidden="true" />
                  <h3 className="font-serif text-base font-semibold text-manuscript-dark">{item.title}</h3>
                  <p className="text-sm leading-[1.85] text-manuscript-muted">{item.body}</p>
                </div>
              );
            })}
          </div>
        </section>

        {/* Registration invitation (login lives in the hero above) */}
        <section className="border-t border-manuscript-border/50 py-10 sm:py-14">
          <div className="grid grid-cols-1 items-center gap-6 rounded-sm border border-manuscript-border/70 bg-manuscript-surface/45 px-5 py-8 sm:px-8 sm:py-10 md:grid-cols-[1.15fr_0.85fr]">
            <div className="space-y-4">
              <p className="manuscript-eyebrow">{t('Begin')}</p>
              <h2 className="font-serif text-2xl sm:text-[2rem] font-semibold leading-[1.4] text-manuscript-ink">
                {t('Your reading ledger awaits')}
              </h2>
              <p className="max-w-lg text-sm sm:text-[15px] leading-[1.9] text-manuscript-muted">
                {t('Create a free ledger with a username and password. Begin at Kural 1 and return each day at your own pace.')}
              </p>
              <ul className="space-y-2.5 pt-1 text-sm text-manuscript-ink">
                {[
                  t('All 1,330 Kurals indexed, with searchable chapters'),
                  t('A daily Kural, a learning journey and a reading calendar'),
                  t('Private reading circles for up to 10 loved ones')
                ].map((line) => (
                  <li key={line} className="flex items-start gap-2.5">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-manuscript-accent" aria-hidden="true" />
                    <span>{line}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="flex flex-col gap-3 md:items-end">
              <Link href="/register" className="btn btn-primary w-full px-6 py-3 sm:w-auto">
                {t('Create Account')}
              </Link>
              <a href="#signin" className="btn btn-secondary w-full px-6 py-3 sm:w-auto">
                {t('Sign In')}
              </a>
              <p className="max-w-xs text-center text-[11px] leading-relaxed text-manuscript-muted md:text-right">
                {t('Simple username and password — no email or social sign-in required.')}
              </p>
            </div>
          </div>
        </section>
      </div>
    </AppShell>
  );
}

export default function HomePage() {
  const { t, formatDate, errorKey } = useI18n();
  const { user, loading: authLoading, refresh: refreshAuth } = useAuth();
  const [data, setData] = useState<TodayReadingResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submittingId, setSubmittingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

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
  }, [errorKey, t]);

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
      setFeedback('Reading recorded with gratitude.');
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
    return <GuestLanding />;
  }

  const statCell = (label: string, value: React.ReactNode) => (
    <div className="px-4 py-3 sm:px-5">
      <p className="text-[10px] font-medium uppercase tracking-[0.12em] text-manuscript-muted">{label}</p>
      <p className="mt-1 font-serif text-xl font-semibold text-manuscript-ink tabular-nums">{value}</p>
    </div>
  );

  return (
    <OolaichuvadiPage
      eyebrow={t('Today · {date}', { date: data ? formatDate(data.todayDate) : t('Daily Reading') })}
      title={t('இன்றைய குறள்')}
      subtitle={t('One Kural. Every Day. Read Together. Grow Together.')}
      maxWidth="reading"
    >
      {loading && !data ? <ManuscriptLoading /> : null}
      {error ? <ManuscriptError message={t(error)} onRetry={() => void loadToday()} /> : null}

      {feedback ? (
        <div
          role="status"
          className="mb-5 rounded-sm border border-manuscript-border bg-manuscript-surface/70 px-4 py-3 text-sm text-manuscript-dark flex items-center gap-2"
        >
          <CheckCircle2 className="h-4 w-4 text-manuscript-accent shrink-0" aria-hidden="true" />
          <span>{t(feedback)}</span>
        </div>
      ) : null}

      {data ? (
        <div className="space-y-6">
          {/* Reading summary */}
          <PalmLeafCard variant="card" className="p-0 overflow-hidden">
            <div className="grid grid-cols-2 divide-x divide-y divide-manuscript-border/50 sm:grid-cols-4 sm:divide-y-0">
              {statCell(
                t('Current Streak'),
                <span className="inline-flex items-center gap-1.5">
                  <Flame className="h-4 w-4 text-manuscript-accent" aria-hidden="true" />
                  {data.streak.currentStreak} {data.streak.currentStreak === 1 ? t('day') : t('days')}
                </span>
              )}
              {statCell(
                t('Longest Streak'),
                <>
                  {data.streak.longestStreak} {data.streak.longestStreak === 1 ? t('day') : t('days')}
                </>
              )}
              {statCell(t('Completed'), <>{data.streak.totalCompleted} / 1,330</>)}
              {statCell(
                t('Pending'),
                <span className="inline-flex items-center gap-1.5">
                  <Clock className="h-4 w-4 text-manuscript-accent" aria-hidden="true" />
                  {data.pendingReadings.length}
                </span>
              )}
            </div>
            <div className="border-t border-manuscript-border/50 px-4 py-4 sm:px-5">
              <ReadingProgress
                completed={data.streak.totalCompleted}
                total={1330}
                label={t('Journey Progress')}
              />
            </div>
          </PalmLeafCard>

          {/* Journey completed or Today's Daily Kural */}
          {data.journeyCompleted ? (
            <PalmLeafCard variant="surface" withBindingHoles className="text-center py-12 space-y-4">
              <Award className="h-7 w-7 text-manuscript-accent mx-auto" aria-hidden="true" />
              <p className="manuscript-eyebrow">{t('Journey')}</p>
              <h2 className="font-serif text-2xl sm:text-3xl font-semibold text-manuscript-ink">
                {t('All 1,330 Kurals Completed')}
              </h2>
              <p className="text-sm text-manuscript-muted max-w-md mx-auto leading-[1.85]">
                {t('Your sequential journey through அறத்துப்பால், பொருட்பால், and காமத்துப்பால் is complete. The journey does not restart automatically. Revisit any couplet anytime in the Library or History.')}
              </p>
              <div className="flex flex-wrap justify-center gap-3 pt-2">
                <Link href="/history" className="btn btn-primary">
                  {t('View Reading History')}
                </Link>
                <Link href="/library" className="btn btn-secondary">
                  {t('Open Library')}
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
                {t('Day 1,330 Reached')}
              </h2>
              <p className="text-sm text-manuscript-muted max-w-md mx-auto leading-relaxed">
                {t('All 1,330 daily assignments have been issued. Complete any remaining pending readings below to finish your journey.')}
              </p>
            </PalmLeafCard>
          )}

          {/* Pending Missed Readings */}
          {data.pendingReadings.length > 0 ? (
            <PalmLeafCard variant="surface" className="space-y-4">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div>
                  <h2 className="font-serif text-xl font-semibold text-manuscript-ink">
                    {t('Pending Readings · விடுபட்ட குறள்கள்')}
                  </h2>
                  <p className="text-xs text-manuscript-muted mt-1 leading-relaxed">
                    {t("Completing missed readings preserves your full history without altering today's assignment or restoring a past broken streak.")}
                  </p>
                </div>
                <span className="text-xs font-medium text-manuscript-accent tabular-nums">
                  {data.pendingReadings.length} {t('pending')}
                </span>
              </div>

              <ul className="divide-y divide-manuscript-border/50 border-t border-manuscript-border/50">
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
                        {t('குறள்')} {item.kuralNumber} · {item.chapter.nameTa}
                      </Link>
                      <p className="text-xs text-manuscript-muted mt-0.5">
                        {item.section.nameTa} {t('· Assigned')} {formatDate(item.assignedDate)}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={submittingId === item.assignmentId}
                      onClick={() => void handleMarkAsRead(item.assignmentId)}
                      className="btn btn-secondary btn-sm shrink-0"
                    >
                      {submittingId === item.assignmentId ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                      ) : (
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      {t('Mark as Read')}
                    </button>
                  </li>
                ))}
              </ul>
            </PalmLeafCard>
          ) : null}

          {/* Quiet invitation to read together */}
          <PalmLeafCard variant="card" className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 py-5 px-5">
            <div className="flex items-start gap-3">
              <Users className="h-5 w-5 text-manuscript-accent shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <h2 className="font-serif text-base font-semibold text-manuscript-ink">
                  {t('Read with Your Loved Ones')}
                </h2>
                <p className="text-xs text-manuscript-muted mt-1 leading-relaxed">
                  {t('Start a private reading circle of up to 10 members with its own shared daily Kural.')}
                </p>
              </div>
            </div>
            <Link href="/together" className="btn btn-secondary btn-sm shrink-0">
              {t('Open Circles')}
            </Link>
          </PalmLeafCard>
        </div>
      ) : null}
    </OolaichuvadiPage>
  );
}
