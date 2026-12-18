'use client';


import { useI18n } from '@/i18n';
import React, { useCallback, useEffect, useState } from 'react';
import { Award, CheckCircle2, Clock, Flame } from 'lucide-react';
import { ApiError, apiFetch } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import type { HistoryResponse, StreakSummary } from '@/lib/types';
import { formatDisplayDate, shiftMonth } from '@/lib/format';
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
  const [streak, setStreak] = useState<StreakSummary | null>(null);
  const [history, setHistory] = useState<HistoryResponse | null>(null);
  const [month, setMonth] = useState<string>('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async (targetMonth?: string) => {
    setLoading(true);
    setError(null);
    try {
      const [sRes, hRes] = await Promise.all([
        apiFetch<StreakSummary>('/api/streak'),
        apiFetch<HistoryResponse>(
          targetMonth ? `/api/readings/history?month=${targetMonth}` : '/api/readings/history'
        )
      ]);
      setStreak(sRes);
      setHistory(hRes);
      setMonth(hRes.month);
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

  return (
    <OolaichuvadiPage
      eyebrow={t("Personal Consistency")}
      title={t("வாசிப்புத் தொடர்ச்சி · Streak")}
      subtitle={t("Steady daily devotion — one Kural every calendar day.")}
      maxWidth="reading"
    >
      {authLoading ? (
        <ManuscriptLoading />
      ) : !user ? (
        <SignInPrompt feature={t("your personal streak")} />
      ) : loading && !streak ? (
        <ManuscriptLoading />
      ) : error ? (
        <ManuscriptError message={t(error)} onRetry={() => void loadData(month || undefined)} />
      ) : streak && history ? (
        <div className="space-y-6">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <PalmLeafCard variant="surface" className="text-center p-4">
              <Flame className="h-5 w-5 text-manuscript-accent mx-auto mb-1" aria-hidden="true" />
              <p className="font-serif text-3xl font-semibold text-manuscript-ink tabular-nums">
                {streak.currentStreak}
              </p>
              <p className="text-xs text-manuscript-muted mt-0.5">{t("Current Streak")}</p>
            </PalmLeafCard>

            <PalmLeafCard variant="surface" className="text-center p-4">
              <Award className="h-5 w-5 text-manuscript-accent mx-auto mb-1" aria-hidden="true" />
              <p className="font-serif text-3xl font-semibold text-manuscript-ink tabular-nums">
                {streak.longestStreak}
              </p>
              <p className="text-xs text-manuscript-muted mt-0.5">{t("Longest Streak")}</p>
            </PalmLeafCard>

            <PalmLeafCard variant="surface" className="text-center p-4">
              <CheckCircle2 className="h-5 w-5 text-manuscript-accent mx-auto mb-1" aria-hidden="true" />
              <p className="font-serif text-3xl font-semibold text-manuscript-ink tabular-nums">
                {streak.totalCompleted}
              </p>
              <p className="text-xs text-manuscript-muted mt-0.5">{t("Kurals Completed")}</p>
            </PalmLeafCard>

            <PalmLeafCard variant="surface" className="text-center p-4">
              <Clock className="h-5 w-5 text-manuscript-accent mx-auto mb-1" aria-hidden="true" />
              <p className="font-serif text-3xl font-semibold text-manuscript-ink tabular-nums">
                {streak.pendingCount}
              </p>
              <p className="text-xs text-manuscript-muted mt-0.5">{t("Pending Readings")}</p>
            </PalmLeafCard>
          </div>

          <PalmLeafCard variant="card" className="space-y-3">
            <ReadingProgress
              completed={streak.totalCompleted}
              total={1330}
              label={t("Journey through all 1,330 Kurals")}
            />
            <p className="text-xs text-manuscript-muted">
              {t("Last on-time reading:")} {formatDate(streak.lastCompletedAssignedDate)} {t("· Timezone:")} {streak.timezone}
            </p>
          </PalmLeafCard>

          <PalmLeafCard variant="surface">
            <StreakCalendar
              month={history.month}
              todayDate={history.todayDate}
              days={history.calendarDays}
              onPrevMonth={() => void loadData(shiftMonth(history.month, -1))}
              onNextMonth={() => void loadData(shiftMonth(history.month, 1))}
            />
          </PalmLeafCard>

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
