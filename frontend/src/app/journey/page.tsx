'use client';

import { useI18n } from '@/i18n';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Award,
  BookOpen,
  CalendarClock,
  Check,
  ChevronRight,
  Flame,
  Lock,
  MapPin,
  Sparkles
} from 'lucide-react';
import { ApiError, apiFetch } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import type {
  ChapterJourneyStatus,
  JourneyChapterNode,
  JourneyResponse,
  JourneySection
} from '@/lib/types';
import {
  ManuscriptError,
  ManuscriptLoading,
  OolaichuvadiPage,
  PalmLeafCard,
  ReadingProgress,
  SignInPrompt
} from '@/components/oolaichuvadi';

function statusLabelKey(status: ChapterJourneyStatus): string {
  switch (status) {
    case 'COMPLETED':
      return 'Completed';
    case 'CURRENT':
      return 'Current';
    case 'AVAILABLE':
      return 'Available';
    default:
      return 'Locked';
  }
}

function ChapterNode({
  chapter,
  index
}: {
  chapter: JourneyChapterNode;
  index: number;
}) {
  const { t, formatDate } = useI18n();
  const wave = Math.sin(index * 0.78) * 1;
  const statusText = t(statusLabelKey(chapter.status));
  const stateClasses =
    chapter.status === 'COMPLETED'
      ? 'bg-manuscript-accent text-manuscript-surface border-manuscript-dark'
      : chapter.status === 'CURRENT'
        ? 'bg-manuscript-surface text-manuscript-dark border-manuscript-dark ring-2 ring-manuscript-accent'
        : chapter.status === 'AVAILABLE'
          ? 'bg-manuscript-card text-manuscript-ink border-manuscript-border'
          : 'bg-manuscript-bg/50 text-manuscript-muted border-dashed border-manuscript-border';

  const Icon =
    chapter.status === 'COMPLETED'
      ? Check
      : chapter.status === 'CURRENT'
        ? MapPin
        : chapter.status === 'AVAILABLE'
          ? BookOpen
          : Lock;

  return (
    <li
      className="journey-node relative flex flex-col items-center text-center"
      style={{ '--offset': wave } as React.CSSProperties}
    >
      <Link
        href={`/journey/${chapter.number}`}
        aria-label={t('Chapter {number} · {name} · {status}', {
          number: chapter.number,
          name: chapter.nameTa,
          status: statusText
        })}
        className={`group inline-flex h-14 w-14 sm:h-16 sm:w-16 items-center justify-center rounded-full border-2 shadow-sm transition-transform hover:scale-105 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-manuscript-dark ${stateClasses}`}
      >
        <span className="sr-only">
          {t('Chapter {number}', { number: chapter.number })}
        </span>
        <span className="flex flex-col items-center leading-none">
          <Icon className="h-4 w-4 mb-0.5" aria-hidden="true" />
          <span className="font-serif text-sm sm:text-base font-semibold tabular-nums">
            {chapter.number}
          </span>
        </span>
      </Link>
      <span className="mt-1.5 max-w-[10.5rem] text-[11px] sm:text-xs font-medium text-manuscript-ink leading-snug">
        {chapter.nameTa}
      </span>
      <span className="text-[10px] text-manuscript-muted leading-snug">
        {chapter.status === 'LOCKED' && chapter.unlocksOn
          ? t('Unlocks {date}', { date: formatDate(chapter.unlocksOn) })
          : chapter.status === 'COMPLETED'
            ? t('{done} / {total} Kurals · Completed', {
                done: chapter.completedKurals,
                total: chapter.totalKurals
              })
            : t('{done} / {total} Kurals', {
                done: chapter.completedKurals,
                total: chapter.totalKurals
              })}
      </span>
    </li>
  );
}

function SectionJourney({
  section,
  chapters
}: {
  section: JourneySection;
  chapters: JourneyChapterNode[];
}) {
  const { t } = useI18n();
  const sectionCompleted = section.status === 'COMPLETED';

  return (
    <section aria-labelledby={`section-${section.id}-heading`} className="space-y-4">
      <PalmLeafCard variant="card" className="space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-[11px] uppercase tracking-[0.12em] text-manuscript-accent">
              {t('{count} chapters', { count: section.chapterCount })} · {t('{count} Kurals', { count: section.kuralCount })}
            </p>
            <h2
              id={`section-${section.id}-heading`}
              className="font-serif text-2xl font-semibold text-manuscript-ink"
            >
              {section.nameTa} <span className="text-base font-normal text-manuscript-muted">· {section.nameEn}</span>
            </h2>
          </div>
          <div className="flex items-center gap-2">
            {sectionCompleted ? (
              <span className="inline-flex items-center gap-1.5 rounded-sm border border-manuscript-dark bg-manuscript-accent px-2.5 py-1 text-xs font-medium text-manuscript-surface">
                <Award className="h-3.5 w-3.5" aria-hidden="true" />
                {t('Section completed')}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-sm border border-manuscript-border bg-manuscript-surface px-2.5 py-1 text-xs font-medium text-manuscript-ink">
                {t(statusLabelKey(section.status))}
              </span>
            )}
          </div>
        </div>
        <ReadingProgress
          completed={section.completedKurals}
          total={section.totalKurals}
          label={t('{done} / {total} Kurals completed', {
            done: section.completedKurals,
            total: section.totalKurals
          })}
        />
      </PalmLeafCard>

      <div className="journey-path relative rounded-sm border border-manuscript-border/50 bg-manuscript-bg/30 px-2 py-6 sm:py-8 overflow-hidden">
        <svg
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 h-full w-full"
          viewBox="0 0 100 1000"
          preserveAspectRatio="none"
        >
          <path
            d="M50 0 C 78 80, 22 170, 50 250 C 78 330, 22 420, 50 500 C 78 580, 22 670, 50 750 C 78 830, 22 920, 50 1000"
            fill="none"
            stroke="currentColor"
            className="text-manuscript-border/60"
            strokeWidth="1.2"
            strokeDasharray="3 4"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
        <ol className="relative z-10 flex flex-col gap-6 sm:gap-8">
          {chapters.map((chapter, index) => (
            <ChapterNode key={chapter.number} chapter={chapter} index={index} />
          ))}
        </ol>
      </div>
    </section>
  );
}

export default function JourneyPage() {
  const { t, formatDate, errorKey } = useI18n();
  const { user, loading: authLoading } = useAuth();
  const [journey, setJourney] = useState<JourneyResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadJourney = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiFetch<JourneyResponse>('/api/journey');
      setJourney(data);
    } catch (err) {
      setError(err instanceof ApiError ? errorKey(err.message) : 'Could not load your learning journey.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!authLoading && user) {
      void loadJourney();
    }
  }, [authLoading, user, loadJourney]);

  const chapterGroups = useMemo(() => {
    if (!journey) return [];
    const bySection = new Map<number, JourneyChapterNode[]>();
    for (const chapter of journey.chapters) {
      const list = bySection.get(chapter.sectionId) ?? [];
      list.push(chapter);
      bySection.set(chapter.sectionId, list);
    }
    return journey.sections.map((section) => ({
      section,
      chapters: bySection.get(section.id) ?? []
    }));
  }, [journey]);

  const currentChapter = journey?.chapters.find(
    (chapter) => chapter.number === journey.currentChapterNumber
  );

  return (
    <OolaichuvadiPage
      eyebrow={t('Learning Journey')}
      title={t('வாசிப்புப் பயணம் · Learning Journey')}
      subtitle={t('Walk through all 133 chapters, one daily Kural at a time. Progress follows your actual reading record.')}
      maxWidth="wide"
      action={
        journey?.currentChapterNumber ? (
          <Link
            href={`/journey/${journey.currentChapterNumber}`}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-manuscript-surface bg-manuscript-accent hover:bg-manuscript-dark border border-manuscript-dark px-3 py-2 rounded-sm"
          >
            <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
            {t('Open current chapter')}
          </Link>
        ) : undefined
      }
    >
      {authLoading ? (
        <ManuscriptLoading />
      ) : !user ? (
        <SignInPrompt feature={t('your learning journey')} />
      ) : loading && !journey ? (
        <ManuscriptLoading label={t('Loading learning journey…')} />
      ) : error ? (
        <ManuscriptError message={t(error)} onRetry={() => void loadJourney()} />
      ) : journey ? (
        <div className="space-y-8">
          <PalmLeafCard variant="surface" withBindingHoles className="space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1">
                <p className="text-xs font-medium uppercase tracking-[0.1em] text-manuscript-accent">
                  {t('Chapter {done} of {total}', {
                    done: journey.completedChapters,
                    total: journey.totalChapters
                  })}
                </p>
                <h2 className="font-serif text-2xl sm:text-3xl font-semibold text-manuscript-ink">
                  {journey.completedChapters === journey.totalChapters
                    ? t('All 133 Chapters Complete')
                    : journey.currentChapterNumber
                      ? t('Current chapter: {number}', { number: journey.currentChapterNumber })
                      : t('Your journey awaits')}
                </h2>
                {currentChapter ? (
                  <p className="text-sm text-manuscript-muted">
                    {t('அதிகாரம்')} {currentChapter.number} · {currentChapter.nameTa} ({currentChapter.nameEn})
                  </p>
                ) : null}
              </div>
              {journey.todayKuralNumber ? (
                <Link
                  href="/"
                  className="inline-flex items-center gap-1.5 rounded-sm border border-manuscript-dark bg-manuscript-surface hover:bg-manuscript-card px-3 py-2 text-xs font-medium text-manuscript-dark"
                >
                  <Flame className="h-3.5 w-3.5 text-manuscript-accent" aria-hidden="true" />
                  {journey.todayCompleted
                    ? t("Today's Kural completed")
                    : t("Today's Kural {number}", { number: journey.todayKuralNumber })}
                  <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              ) : null}
            </div>

            <ReadingProgress
              completed={journey.completedKurals}
              total={journey.totalKurals}
              label={t('{done} / {total} Kurals across all three sections', {
                done: journey.completedKurals,
                total: journey.totalKurals
              })}
            />

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
              <div className="rounded-sm border border-manuscript-border/70 bg-manuscript-surface/60 px-2 py-2.5">
                <p className="font-serif text-xl font-semibold text-manuscript-ink tabular-nums">
                  {journey.completedChapters} / {journey.totalChapters}
                </p>
                <p className="text-[11px] text-manuscript-muted">{t('Chapters completed')}</p>
              </div>
              <div className="rounded-sm border border-manuscript-border/70 bg-manuscript-surface/60 px-2 py-2.5">
                <p className="font-serif text-xl font-semibold text-manuscript-ink tabular-nums">
                  {journey.completedKurals} / {journey.totalKurals}
                </p>
                <p className="text-[11px] text-manuscript-muted">{t('Kurals read')}</p>
              </div>
              <div className="rounded-sm border border-manuscript-border/70 bg-manuscript-surface/60 px-2 py-2.5">
                <p className="font-serif text-xl font-semibold text-manuscript-ink tabular-nums">
                  {journey.streak.currentStreak}
                </p>
                <p className="text-[11px] text-manuscript-muted">{t('Current Streak')}</p>
              </div>
              <div className="rounded-sm border border-manuscript-border/70 bg-manuscript-surface/60 px-2 py-2.5">
                <p className="font-serif text-xl font-semibold text-manuscript-ink tabular-nums">
                  {journey.progressPercent}%
                </p>
                <p className="text-[11px] text-manuscript-muted">{t('Journey Progress')}</p>
              </div>
            </div>

            {journey.nextUnlockDate ? (
              <p className="inline-flex items-center gap-1.5 text-xs text-manuscript-muted">
                <CalendarClock className="h-3.5 w-3.5" aria-hidden="true" />
                {t('Next chapter unlocks naturally on {date} as your daily reading continues.', {
                  date: formatDate(journey.nextUnlockDate)
                })}
              </p>
            ) : null}

            {journey.completedChapters > 0 ? (
              <div
                role="status"
                className="flex items-start gap-2.5 rounded-sm border border-manuscript-accent bg-manuscript-bg px-3 py-2.5 text-xs text-manuscript-dark"
              >
                <Sparkles className="h-4 w-4 text-manuscript-accent shrink-0 mt-0.5" aria-hidden="true" />
                <span>
                  {t('Milestone: you have completed {chapters} chapters and {kurals} Kurals. Every chapter read is a milestone to celebrate.', {
                    chapters: journey.completedChapters,
                    kurals: journey.completedKurals
                  })}
                </span>
              </div>
            ) : null}
          </PalmLeafCard>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-[11px] text-manuscript-muted">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-3 w-3 rounded-full bg-manuscript-accent border border-manuscript-dark" />
              {t('Completed')}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-3 w-3 rounded-full bg-manuscript-surface border border-manuscript-dark" />
              {t('Current')}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-3 w-3 rounded-full bg-manuscript-card border border-manuscript-border" />
              {t('Available')}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-3 w-3 rounded-full bg-manuscript-bg/50 border border-dashed border-manuscript-border" />
              {t('Locked')}
            </span>
          </div>

          <div className="space-y-10">
            {chapterGroups.map(({ section, chapters }) => (
              <SectionJourney key={section.id} section={section} chapters={chapters} />
            ))}
          </div>
        </div>
      ) : null}
    </OolaichuvadiPage>
  );
}
