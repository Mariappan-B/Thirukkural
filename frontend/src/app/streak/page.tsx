'use client';

import { useI18n } from '@/i18n';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Award,
  CalendarDays,
  CheckCircle2,
  Clock,
  Flame,
  Loader2,
  Lock,
  Percent
} from 'lucide-react';
import { ApiError, apiFetch } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import type { ReadingCalendarDay, ReadingCalendarResponse } from '@/lib/types';
import { shiftMonth } from '@/lib/format';
import {
  ManuscriptError,
  ManuscriptLoading,
  OolaichuvadiPage,
  PalmLeafCard,
  ReadingProgress,
  SignInPrompt,
  StreakCalendar
} from '@/components/oolaichuvadi';

export default function StreakPage() {
  const { t, formatDate, errorKey } = useI18n();
  const { user, loading: authLoading } = useAuth();
  const [calendar, setCalendar] = useState<ReadingCalendarResponse | null>(null);
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [recoveringId, setRecoveringId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);

  const loadData = useCallback(async (targetMonth?: string) => {
    setLoading(true);
    setError(null);
    setActionError(null);
    try {
      const url = targetMonth
        ? `/api/readings/calendar?month=${targetMonth}`
        : '/api/readings/calendar';
      const data = await apiFetch<ReadingCalendarResponse>(url);
      setCalendar(data);
      setSelectedDate((current) => current ?? data.todayDate);
    } catch (err) {
      setError(err instanceof ApiError ? errorKey(err.message) : 'Unable to load streak information.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!authLoading && user) {
      void loadData();
    }
  }, [authLoading, user, loadData]);

  const selectedDay: ReadingCalendarDay | null = useMemo(() => {
    if (!calendar || !selectedDate) return null;
    return calendar.days.find((day) => day.date === selectedDate) ?? null;
  }, [calendar, selectedDate]);

  async function handleRecover(day: ReadingCalendarDay) {
    if (!day.assignmentId) return;
    setRecoveringId(day.assignmentId);
    setActionError(null);
    setActionSuccess(null);
    try {
      await apiFetch('/api/readings/complete', {
        method: 'POST',
        body: JSON.stringify({ assignmentId: day.assignmentId })
      });
      await loadData(calendar?.month);
      setActionSuccess('Reading recovered and recorded on its actual completion date.');
    } catch (err) {
      setActionError(err instanceof ApiError ? errorKey(err.message) : 'Could not save your reading.');
    } finally {
      setRecoveringId(null);
    }
  }

  return (
    <OolaichuvadiPage
      eyebrow={t("Personal Consistency")}
      title={t("வாசிப்புத் தொடர்ச்சி · Streak")}
      subtitle={t("Steady daily devotion — one Kural every calendar day.")}
      maxWidth="wide"
    >
      {authLoading ? (
        <ManuscriptLoading />
      ) : !user ? (
        <SignInPrompt feature={t("your personal streak")} />
      ) : loading && !calendar ? (
        <ManuscriptLoading />
      ) : error ? (
        <ManuscriptError message={t(error)} onRetry={() => void loadData(calendar?.month)} />
      ) : calendar ? (
        <div className="space-y-6">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 sm:gap-4">
            <PalmLeafCard variant="surface" className="text-center p-4">
              <Flame className="h-5 w-5 text-manuscript-accent mx-auto mb-1" aria-hidden="true" />
              <p className="font-serif text-3xl font-semibold text-manuscript-ink tabular-nums">
                {calendar.stats.currentStreak}
              </p>
              <p className="text-xs text-manuscript-muted mt-0.5">{t("Current Streak")}</p>
            </PalmLeafCard>

            <PalmLeafCard variant="surface" className="text-center p-4">
              <Award className="h-5 w-5 text-manuscript-accent mx-auto mb-1" aria-hidden="true" />
              <p className="font-serif text-3xl font-semibold text-manuscript-ink tabular-nums">
                {calendar.stats.longestStreak}
              </p>
              <p className="text-xs text-manuscript-muted mt-0.5">{t("Longest Streak")}</p>
            </PalmLeafCard>

            <PalmLeafCard variant="surface" className="text-center p-4">
              <CheckCircle2 className="h-5 w-5 text-manuscript-accent mx-auto mb-1" aria-hidden="true" />
              <p className="font-serif text-3xl font-semibold text-manuscript-ink tabular-nums">
                {calendar.stats.totalCompletedDays}
              </p>
              <p className="text-xs text-manuscript-muted mt-0.5">{t("Total Completed Days")}</p>
            </PalmLeafCard>

            <PalmLeafCard variant="surface" className="text-center p-4">
              <Lock className="h-5 w-5 text-manuscript-accent mx-auto mb-1" aria-hidden="true" />
              <p className="font-serif text-3xl font-semibold text-manuscript-ink tabular-nums">
                {calendar.stats.totalMissedDays}
              </p>
              <p className="text-xs text-manuscript-muted mt-0.5">{t("Total Missed Days")}</p>
            </PalmLeafCard>

            <PalmLeafCard variant="surface" className="text-center p-4">
              <CalendarDays className="h-5 w-5 text-manuscript-accent mx-auto mb-1" aria-hidden="true" />
              <p className="font-serif text-3xl font-semibold text-manuscript-ink tabular-nums">
                {calendar.stats.monthlyCompletionPercent}%
              </p>
              <p className="text-xs text-manuscript-muted mt-0.5">{t("Monthly Completion")}</p>
            </PalmLeafCard>

            <PalmLeafCard variant="surface" className="text-center p-4">
              <Percent className="h-5 w-5 text-manuscript-accent mx-auto mb-1" aria-hidden="true" />
              <p className="font-serif text-3xl font-semibold text-manuscript-ink tabular-nums">
                {calendar.stats.overallConsistencyPercent}%
              </p>
              <p className="text-xs text-manuscript-muted mt-0.5">{t("Overall Consistency")}</p>
            </PalmLeafCard>
          </div>

          <PalmLeafCard variant="card" className="space-y-3">
            <ReadingProgress
              completed={calendar.stats.totalCompleted}
              total={1330}
              label={t("Journey through all 1,330 Kurals")}
            />
            <p className="text-xs text-manuscript-muted inline-flex items-center gap-1.5">
              <Clock className="h-3.5 w-3.5" aria-hidden="true" />
              {t("Last on-time reading:")} {formatDate(calendar.stats.lastCompletedAssignedDate)} {t("· Timezone:")} {calendar.timezone}
            </p>
          </PalmLeafCard>

          <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
            <PalmLeafCard variant="surface" className="lg:col-span-3">
              <StreakCalendar
                month={calendar.month}
                todayDate={calendar.todayDate}
                days={calendar.days}
                selectedDate={selectedDate}
                onSelectDate={(date) => {
                  setSelectedDate(date);
                  setActionError(null);
                  setActionSuccess(null);
                }}
                onPrevMonth={() => {
                  setSelectedDate(null);
                  void loadData(shiftMonth(calendar.month, -1));
                }}
                onNextMonth={() => {
                  setSelectedDate(null);
                  void loadData(shiftMonth(calendar.month, 1));
                }}
              />
            </PalmLeafCard>

            <PalmLeafCard variant="card" className="lg:col-span-2 space-y-3">
              <h2 className="font-serif text-lg font-semibold text-manuscript-ink">
                {t("Selected Day")}
              </h2>

              {actionError ? (
                <div role="alert" className="rounded-sm border border-manuscript-dark bg-manuscript-surface px-3 py-2 text-xs text-manuscript-dark">
                  {t(actionError)}
                </div>
              ) : null}
              {actionSuccess ? (
                <div role="status" className="rounded-sm border border-manuscript-border bg-manuscript-surface px-3 py-2 text-xs text-manuscript-dark">
                  {t(actionSuccess)}
                </div>
              ) : null}

              {selectedDay ? (
                <div className="space-y-3 text-sm">
                  <p className="text-xs uppercase tracking-[0.08em] text-manuscript-muted">
                    {formatDate(selectedDay.date)}
                  </p>

                  {selectedDay.status === 'COMPLETED_ON_TIME' ? (
                    <p className="inline-flex items-center gap-1.5 text-manuscript-dark font-medium">
                      <CheckCircle2 className="h-4 w-4 text-manuscript-accent" aria-hidden="true" />
                      {t("Completed on time")}
                    </p>
                  ) : selectedDay.status === 'COMPLETED_LATE' ? (
                    <p className="inline-flex items-center gap-1.5 text-manuscript-dark font-medium">
                      <CheckCircle2 className="h-4 w-4 text-manuscript-accent" aria-hidden="true" />
                      {t("Recovered later")}
                    </p>
                  ) : selectedDay.status === 'TODAY_PENDING' ? (
                    <p className="inline-flex items-center gap-1.5 text-manuscript-ink font-medium">
                      <Clock className="h-4 w-4 text-manuscript-accent" aria-hidden="true" />
                      {t("Today · awaiting your reading")}
                    </p>
                  ) : selectedDay.status === 'MISSED' ? (
                    <p className="inline-flex items-center gap-1.5 text-manuscript-muted font-medium">
                      <Lock className="h-4 w-4" aria-hidden="true" />
                      {t("Missed")}
                    </p>
                  ) : selectedDay.status === 'FUTURE' ? (
                    <p className="text-manuscript-muted">{t("Future reading day")}</p>
                  ) : (
                    <p className="text-manuscript-muted">{t("No reading scheduled for this day.")}</p>
                  )}

                  {selectedDay.kuralNumber !== null ? (
                    <div className="rounded-sm border border-manuscript-border/70 bg-manuscript-surface/70 p-3 space-y-1.5">
                      <p className="font-serif text-base font-semibold text-manuscript-ink">
                        {t("குறள்")} {selectedDay.kuralNumber}
                        {selectedDay.chapter ? ` · ${selectedDay.chapter.nameTa}` : ''}
                      </p>
                      {selectedDay.section ? (
                        <p className="text-xs text-manuscript-muted">{selectedDay.section.nameTa}</p>
                      ) : null}
                      {selectedDay.line1Ta || selectedDay.line2Ta ? (
                        <p lang="ta" className="font-serif text-sm leading-relaxed text-manuscript-ink pt-1">
                          {selectedDay.line1Ta}
                          {selectedDay.line2Ta ? ` ${selectedDay.line2Ta}` : ''}
                        </p>
                      ) : null}
                      {selectedDay.completedDate ? (
                        <p className="text-xs text-manuscript-muted pt-1">
                          {t("Completed on:")} {formatDate(selectedDay.completedDate)}
                        </p>
                      ) : null}
                    </div>
                  ) : null}

                  <div className="flex flex-wrap gap-2 pt-1">
                    {selectedDay.status === 'TODAY_PENDING' ? (
                      <Link
                        href="/"
                        className="inline-flex items-center gap-1.5 rounded-sm bg-manuscript-accent hover:bg-manuscript-dark text-manuscript-surface border border-manuscript-dark px-3 py-2 text-xs font-medium"
                      >
                        {t("Open Today's Kural")}
                      </Link>
                    ) : null}
                    {selectedDay.status === 'MISSED' && selectedDay.assignmentId ? (
                      <button
                        type="button"
                        disabled={recoveringId === selectedDay.assignmentId}
                        onClick={() => void handleRecover(selectedDay)}
                        className="inline-flex items-center gap-1.5 rounded-sm bg-manuscript-accent hover:bg-manuscript-dark text-manuscript-surface border border-manuscript-dark px-3 py-2 text-xs font-medium cursor-pointer disabled:opacity-60"
                      >
                        {recoveringId === selectedDay.assignmentId ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                        ) : (
                          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                        {recoveringId === selectedDay.assignmentId ? t('Saving…') : t('Recover this reading')}
                      </button>
                    ) : null}
                    {selectedDay.kuralNumber !== null ? (
                      <Link
                        href={`/library/${selectedDay.kuralNumber}`}
                        className="inline-flex items-center gap-1.5 rounded-sm border border-manuscript-border bg-manuscript-surface hover:bg-manuscript-card px-3 py-2 text-xs font-medium text-manuscript-dark"
                      >
                        {t("Open Kural")}
                      </Link>
                    ) : null}
                  </div>
                </div>
              ) : (
                <p className="text-sm text-manuscript-muted">
                  {t("Select a date on the calendar to see its reading details.")}
                </p>
              )}
            </PalmLeafCard>
          </div>

          <PalmLeafCard variant="card" className="space-y-2 text-xs text-manuscript-muted leading-relaxed">
            <h2 className="font-serif text-base font-semibold text-manuscript-ink">
              {t("Streak Guidelines")}
            </h2>
            <ul className="list-disc pl-5 space-y-1">
              <li>{t("Complete today's assigned Kural on its scheduled calendar day to extend your streak.")}</li>
              <li>{t("Completing multiple missed Kurals on the same day counts as only one streak day.")}</li>
              <li>{t("Your longest streak is always preserved even if a missed day resets the current streak.")}</li>
              <li>{t("Completing an older missed Kural never restores a previously broken streak.")}</li>
              <li>{t("Personal streaks remain separate from private reading circle group streaks.")}</li>
            </ul>
          </PalmLeafCard>
        </div>
      ) : null}
    </OolaichuvadiPage>
  );
}
