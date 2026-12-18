'use client';


import { useI18n } from '@/i18n';
import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { ApiError, apiFetch } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import type { HistoryResponse } from '@/lib/types';
import { formatDisplayDate, shiftMonth } from '@/lib/format';
import {
  ManuscriptEmpty,
  ManuscriptError,
  ManuscriptLoading,
  OolaichuvadiPage,
  PalmLeafCard,
  SignInPrompt,
  StreakCalendar
} from '@/components/oolaichuvadi';

export default function HistoryPage() {
  const { t, formatDate, errorKey } = useI18n();
  const { user, loading: authLoading } = useAuth();
  const [history, setHistory] = useState<HistoryResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadHistory = useCallback(async (month?: string) => {
    setLoading(true);
    setError(null);
    try {
      const url = month ? `/api/readings/history?month=${month}` : '/api/readings/history';
      const data = await apiFetch<HistoryResponse>(url);
      setHistory(data);
    } catch (err) {
      setError(err instanceof ApiError ? errorKey(err.message) : 'Unable to load reading history.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!authLoading && user) {
      void loadHistory();
    }
  }, [authLoading, user, loadHistory]);

  return (
    <OolaichuvadiPage
      eyebrow={t("Personal Reading Ledger")}
      title={t("வாசிப்பு வரலாறு · History")}
      subtitle={t("Original assignment dates and actual completion dates are preserved separately.")}
      maxWidth="wide"
    >
      {authLoading ? (
        <ManuscriptLoading />
      ) : !user ? (
        <SignInPrompt feature={t("your reading history")} />
      ) : loading && !history ? (
        <ManuscriptLoading />
      ) : error ? (
        <ManuscriptError message={t(error)} onRetry={() => void loadHistory(history?.month)} />
      ) : history ? (
        <div className="space-y-6">
          <PalmLeafCard variant="card" className="grid grid-cols-2 sm:grid-cols-4 gap-4 py-4">
            <div>
              <p className="text-[11px] uppercase tracking-[0.08em] text-manuscript-muted">{t("Total Completed")}</p>
              <p className="font-serif text-xl font-semibold text-manuscript-ink tabular-nums">
                {history.summary.totalCompleted}
              </p>
            </div>
            <div>
              <p className="text-[11px] uppercase tracking-[0.08em] text-manuscript-muted">{t("Current Streak")}</p>
              <p className="font-serif text-xl font-semibold text-manuscript-ink tabular-nums">
                {history.summary.currentStreak} {t("days")}
              </p>
            </div>
            <div>
              <p className="text-[11px] uppercase tracking-[0.08em] text-manuscript-muted">{t("Longest Streak")}</p>
              <p className="font-serif text-xl font-semibold text-manuscript-ink tabular-nums">
                {history.summary.longestStreak} {t("days")}
              </p>
            </div>
            <div>
              <p className="text-[11px] uppercase tracking-[0.08em] text-manuscript-muted">{t("Pending Missed")}</p>
              <p className="font-serif text-xl font-semibold text-manuscript-ink tabular-nums">
                {history.summary.pendingCount}
              </p>
            </div>
          </PalmLeafCard>

          <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
            <PalmLeafCard variant="surface" className="lg:col-span-2">
              <StreakCalendar
                month={history.month}
                todayDate={history.todayDate}
                days={history.calendarDays}
                onPrevMonth={() => void loadHistory(shiftMonth(history.month, -1))}
                onNextMonth={() => void loadHistory(shiftMonth(history.month, 1))}
              />
            </PalmLeafCard>

            <PalmLeafCard variant="card" className="lg:col-span-3 space-y-4">
              <h2 className="font-serif text-lg font-semibold text-manuscript-ink">
                {t("Chronological Reading Ledger")}
              </h2>

              {history.items.length === 0 ? (
                <ManuscriptEmpty
                  title={t("Your ledger begins today")}
                  description={t("Mark your first Kural as read on the Home page to record it here.")}
                  actionHref="/"
                  actionLabel={t("Open Today's Kural")}
                />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="border-b border-manuscript-border text-manuscript-muted uppercase tracking-[0.06em]">
                        <th className="py-2 pr-3">{t("Kural")}</th>
                        <th className="py-2 pr-3">{t("Assigned")}</th>
                        <th className="py-2 pr-3">{t("Completed")}</th>
                        <th className="py-2">{t("Status")}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-manuscript-border/50">
                      {history.items.map((item) => (
                        <tr key={item.assignmentId}>
                          <td className="py-2.5 pr-3 font-serif text-sm text-manuscript-ink">
                            <Link
                              href={`/library/${item.kuralNumber}`}
                              className="hover:text-manuscript-accent"
                            >
                              {t("குறள்")} {item.kuralNumber} · {item.chapter.nameTa}
                            </Link>
                          </td>
                          <td className="py-2.5 pr-3 whitespace-nowrap text-manuscript-muted">
                            {formatDate(item.assignedDate)}
                          </td>
                          <td className="py-2.5 pr-3 whitespace-nowrap text-manuscript-muted">
                            {item.completedDate ? formatDate(item.completedDate) : '—'}
                          </td>
                          <td className="py-2.5 whitespace-nowrap">
                            {item.status === 'COMPLETED_ON_TIME' ? (
                              <span className="text-manuscript-dark font-medium">{t("On time")}</span>
                            ) : item.status === 'COMPLETED_LATE' ? (
                              <span className="text-manuscript-accent">{t("Recovered later")}</span>
                            ) : item.status === 'TODAY_PENDING' ? (
                              <span className="text-manuscript-ink font-medium">{t("Today")}</span>
                            ) : (
                              <span className="text-manuscript-muted">{t("Pending")}</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </PalmLeafCard>
          </div>
        </div>
      ) : null}
    </OolaichuvadiPage>
  );
}
