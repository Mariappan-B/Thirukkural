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
        ? 'bg-manuscript-surface text-manuscript-dark border-manuscript-dark ring-2 ring-manuscript-accent ring-offset-2 ring-offset-manuscript-bg'
        : chapter.status === 'AVAILABLE'
          ? 'bg-manuscript-card text-manuscript-ink border-manuscript-border hover:bg-manuscript-surface'
          : 'bg-manuscript-bg/60 text-manuscript-muted border-dashed border-manuscript-border';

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
        className={`group inline-flex h-14 w-14 sm:h-16 sm:w-16 items-center justify-center rounded-full border shadow-[0_2px_5px_rgba(73,50,31,0.08)] transition-all hover:-translate-y-0.5 hover:shadow-[0_5px_12px_rgba(73,50,31,0.14)] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-manuscript-dark ${stateClasses}`}
      >
        <span className="sr-only">{t('Chapter {number}', { number: chapter.number })}</span>
        <span className="flex flex-col items-center leading-none">
          <Icon className="h-3.5 w-3.5 mb-1 opacity-90" aria-hidden="true" />
          <span className="font-serif text-sm sm:text-base font-semibold tabular-nums">
            {chapter.number}
          </span>
        </span>
      </Link>
      <span className="mt-2 max-w-[10.5rem] font-serif text-xs sm:text-[13px] font-medium text-manuscript-ink leading-snug">
        {chapter.nameTa}
      </span>
      <span className="mt-0.5 text-[10px] text-manuscript-muted leading-snug">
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
  chapters,
  sectionIndex
}: {
  section: JourneySection;
  chapters: JourneyChapterNode[];
  sectionIndex: number;
}) {
  const { t } = useI18n();
  const sectionCompleted = section.status === 'COMPLETED';
  const romanNumerals = ['I', 'II', 'III'];
  const marker = romanNumerals[sectionIndex] ?? String(sectionIndex + 1);

  return (
    <section aria-labelledby={`section-${section.id}-heading`} className="space-y-5">
      <div className="flex flex-col gap-4 border-b border-manuscript-border/60 pb-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex items-start gap-4">
          <span
            aria-hidden="true"
            className="mt-1 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-manuscript-border/80 bg-manuscript-surface/60 font-serif text-sm font-semibold text-manuscript-accent"
          >
            {marker}
          </span>
          <div>
            <p className="manuscript-eyebrow">
              {t('{count} chapters', { count: section.chapterCount })} · {t('{count} Kurals', { count: section.kuralCount })}
            </p>
            <h2
              id={`section-${section.id}-heading`}
              className="mt-1 font-serif text-2xl sm:text-[1.75rem] font-semibold leading-[1.35] text-manuscript-ink"
            >
              {section.nameTa}{' '}
              <span className="text-base font-normal text-manuscript-muted">· {section.nameEn}</span>
            </h2>
          </div>
        </div>
        <div className="flex items-center gap-2 sm:justify-end">
          {sectionCompleted ? (
            <span className="inline-flex items-center gap-1.5 rounded-sm border border-manuscript-dark bg-manuscript-accent px-2.5 py-1 text-xs font-medium text-manuscript-surface">
              <Award className="h-3.5 w-3.5" aria-hidden="true" />
              {t('Section completed')}
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-sm border border-manuscript-border/80 bg-manuscript-surface/60 px-2.5 py-1 text-xs font-medium text-manuscript-ink">
              {t(statusLabelKey(section.status))}
            </span>
          )}
        </div>
      </div>

      <div className="max-w-xl">
        <ReadingProgress
          completed={section.completedKurals}
          total={section.totalKurals}
          label={t('{done} / {total} Kurals completed', {
            done: section.completedKurals,
            total: section.totalKurals
          })}
        />
      </div>

      <div className="journey-path relative rounded-sm border border-manuscript-border/50 bg-manuscript-surface/30 px-2 py-8 sm:py-10 overflow-hidden">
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
            className="text-manuscript-border/70"
            strokeWidth="1.2"
            strokeDasharray="2 5"
            strokeLinecap="round"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
        <ol className="relative z-10 flex flex-col gap-7 sm:gap-9">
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
  }, [errorKey]);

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
            className="btn btn-primary btn-sm"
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
        <div className="space-y-9">
          <PalmLeafCard variant="surface" withBindingHoles className="space-y-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="space-y-1.5">
                <p className="manuscript-eyebrow">
                  {t('Chapter {done} of {total}', {
                    done: journey.completedChapters,
                    total: journey.totalChapters
                  })}
                </p>
                <h2 className="font-serif text-2xl sm:text-[1.9rem] font-semibold leading-[1.35] text-manuscript-ink">
                  {journey.completedChapters === journey.totalChapters
                    ? t('All 133 Chapters Complete')
                    : journey.currentChapterNumber
                      ? t('Current chapter: {number}', { number: journey.currentChapterNumber })
                      : t('Your journey awaits')}
                </h2>
                {currentChapter ? (
                  <p className="text-sm text-manuscript-muted">
                    {t('அதிகாரம்')} {currentChapter.number} ·{' '}
                    <span lang="ta" className="font-serif text-manuscript-dark">{currentChapter.nameTa}</span> ({currentChapter.nameEn})
                  </p>
                ) : null}
              </div>
              {journey.todayKuralNumber ? (
                <Link
                  href="/"
                  className="inline-flex items-center gap-1.5 rounded-sm border border-manuscript-border bg-manuscript-surface/70 px-3 py-2 text-xs font-medium text-manuscript-dark transition-colors hover:bg-manuscript-card"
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

            <div className="grid grid-cols-2 gap-px overflow-hidden rounded-sm border border-manuscript-border/60 bg-manuscript-border/50 sm:grid-cols-4">
              <div className="bg-manuscript-surface/70 px-3 py-3 text-center">
                <p className="font-serif text-xl sm:text-2xl font-semibold text-manuscript-ink tabular-nums">
                  {journey.completedChapters} / {journey.totalChapters}
                </p>
                <p className="mt-0.5 text-[11px] text-manuscript-muted">{t('Chapters completed')}</p>
              </div>
              <div className="bg-manuscript-surface/70 px-3 py-3 text-center">
                <p className="font-serif text-xl sm:text-2xl font-semibold text-manuscript-ink tabular-nums">
                  {journey.completedKurals} / {journey.totalKurals}
                </p>
                <p className="mt-0.5 text-[11px] text-manuscript-muted">{t('Kurals read')}</p>
              </div>
              <div className="bg-manuscript-surface/70 px-3 py-3 text-center">
                <p className="font-serif text-xl sm:text-2xl font-semibold text-manuscript-ink tabular-nums">
                  {journey.streak.currentStreak}
                </p>
                <p className="mt-0.5 text-[11px] text-manuscript-muted">{t('Current Streak')}</p>
              </div>
              <div className="bg-manuscript-surface/70 px-3 py-3 text-center">
                <p className="font-serif text-xl sm:text-2xl font-semibold text-manuscript-ink tabular-nums">
                  {journey.progressPercent}%
                </p>
                <p className="mt-0.5 text-[11px] text-manuscript-muted">{t('Journey Progress')}</p>
              </div>
            </div>

            {journey.nextUnlockDate ? (
              <p className="inline-flex items-start gap-1.5 text-xs text-manuscript-muted leading-relaxed">
                <CalendarClock className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                {t('Next chapter unlocks naturally on {date} as your daily reading continues.', {
                  date: formatDate(journey.nextUnlockDate)
                })}
              </p>
            ) : null}

            {journey.completedChapters > 0 ? (
              <div
                role="status"
                className="flex items-start gap-2.5 rounded-sm border border-manuscript-border bg-manuscript-bg/60 px-3.5 py-3 text-xs text-manuscript-dark leading-relaxed"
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

          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-[11px] text-manuscript-muted">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-manuscript-accent border border-manuscript-dark" />
              {t('Completed')}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-manuscript-surface border border-manuscript-dark" />
              {t('Current')}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-manuscript-card border border-manuscript-border" />
              {t('Available')}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-manuscript-bg/60 border border-dashed border-manuscript-border" />
              {t('Locked')}
            </span>
          </div>

          <div className="space-y-12">
            {chapterGroups.map(({ section, chapters }, index) => (
              <SectionJourney
                key={section.id}
                section={section}
                chapters={chapters}
                sectionIndex={index}
              />
            ))}
          </div>
        </div>
      ) : null}
    </OolaichuvadiPage>
  );
}
