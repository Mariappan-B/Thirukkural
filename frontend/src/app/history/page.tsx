'use client';

import { useI18n } from '@/i18n';
import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { ApiError, apiFetch } from '@/lib/api';
import { useAuth } from '@/lib/auth-context';
import type { HistoryResponse } from '@/lib/types';
import { shiftMonth } from '@/lib/format';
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
  }, [errorKey]);

  useEffect(() => {
    if (!authLoading && user) {
      void loadHistory();
    }
  }, [authLoading, user, loadHistory]);

  const statusBadge = (status: string) => {
    if (status === 'COMPLETED_ON_TIME') {
      return 'border-manuscript-dark bg-manuscript-accent text-manuscript-surface';
    }
    if (status === 'COMPLETED_LATE') {
      return 'border-manuscript-border bg-manuscript-surface text-manuscript-accent';
    }
    if (status === 'TODAY_PENDING') {
      return 'border-manuscript-dark bg-manuscript-surface text-manuscript-dark';
    }
    return 'border-manuscript-border/70 bg-manuscript-bg/50 text-manuscript-muted';
  };

  return (
    <OolaichuvadiPage
      eyebrow={t('Personal Reading Ledger')}
      title={t('வாசிப்பு வரலாறு · History')}
      subtitle={t('Original assignment dates and actual completion dates are preserved separately.')}
      maxWidth="wide"
    >
      {authLoading ? (
        <ManuscriptLoading />
      ) : !user ? (
        <SignInPrompt feature={t('your reading history')} />
      ) : loading && !history ? (
        <ManuscriptLoading />
      ) : error ? (
        <ManuscriptError message={t(error)} onRetry={() => void loadHistory(history?.month)} />
      ) : history ? (
        <div className="space-y-6">
          <PalmLeafCard variant="surface" className="p-0 overflow-hidden">
            <div className="grid grid-cols-2 divide-x divide-y divide-manuscript-border/50 sm:grid-cols-4 sm:divide-y-0">
              {[
                ['Total Completed', history.summary.totalCompleted],
                [
                  'Current Streak',
                  `${history.summary.currentStreak} ${t('days')}`
                ],
                [
                  'Longest Streak',
                  `${history.summary.longestStreak} ${t('days')}`
                ],
                ['Pending Missed', history.summary.pendingCount]
              ].map(([label, value]) => (
                <div key={String(label)} className="px-4 py-4 sm:px-5">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.13em] text-manuscript-muted">
                    {t(String(label))}
                  </p>
                  <p className="mt-1.5 font-serif text-2xl font-semibold text-manuscript-ink tabular-nums">
                    {value}
                  </p>
                </div>
              ))}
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
              <div className="flex items-baseline justify-between gap-3 border-b border-manuscript-border/50 pb-3">
                <h2 className="font-serif text-lg sm:text-xl font-semibold text-manuscript-ink">
                  {t('Chronological Reading Ledger')}
                </h2>
                <span className="text-[11px] uppercase tracking-[0.12em] text-manuscript-muted">
                  {history.month}
                </span>
              </div>

              {history.items.length === 0 ? (
                <ManuscriptEmpty
                  title={t('Your ledger begins today')}
                  description={t('Mark your first Kural as read on the Home page to record it here.')}
                  actionHref="/"
                  actionLabel={t("Open Today's Kural")}
                />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="border-b border-manuscript-border text-manuscript-muted uppercase tracking-[0.09em]">
                        <th className="py-2.5 pr-3 font-medium">{t('Kural')}</th>
                        <th className="py-2.5 pr-3 font-medium">{t('Assigned')}</th>
                        <th className="py-2.5 pr-3 font-medium">{t('Completed')}</th>
                        <th className="py-2.5 font-medium">{t('Status')}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-manuscript-border/40">
                      {history.items.map((item) => (
                        <tr key={item.assignmentId} className="align-top">
                          <td className="py-3 pr-3">
                            <Link
                              href={`/library/${item.kuralNumber}`}
                              className="font-serif text-sm text-manuscript-ink hover:text-manuscript-accent"
                            >
                              {t('குறள்')} {item.kuralNumber}
                              <span className="block text-[11px] text-manuscript-muted mt-0.5">
                                {item.chapter.nameTa}
                              </span>
                            </Link>
                          </td>
                          <td className="py-3 pr-3 whitespace-nowrap text-manuscript-muted tabular-nums">
                            {formatDate(item.assignedDate)}
                          </td>
                          <td className="py-3 pr-3 whitespace-nowrap text-manuscript-muted tabular-nums">
                            {item.completedDate ? formatDate(item.completedDate) : '—'}
                          </td>
                          <td className="py-3 whitespace-nowrap">
                            <span
                              className={`inline-flex rounded-sm border px-2 py-0.5 text-[11px] font-medium ${statusBadge(item.status)}`}
                            >
                              {item.status === 'COMPLETED_ON_TIME'
                                ? t('On time')
                                : item.status === 'COMPLETED_LATE'
                                  ? t('Recovered later')
                                  : item.status === 'TODAY_PENDING'
                                    ? t('Today')
                                    : t('Pending')}
                            </span>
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
