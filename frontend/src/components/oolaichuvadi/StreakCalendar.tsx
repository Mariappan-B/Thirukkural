'use client';

import { useI18n } from '@/i18n';
import React from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { getMonthDaysGrid } from '@/lib/format';

export interface CalendarDayEntry {
  date: string;
  kuralNumber: number;
  status: 'COMPLETED_ON_TIME' | 'COMPLETED_LATE' | 'PENDING' | 'TODAY_PENDING';
  completedDate: string | null;
}

interface StreakCalendarProps {
  month: string;
  todayDate: string;
  days: CalendarDayEntry[];
  onPrevMonth?: () => void;
  onNextMonth?: () => void;
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function StreakCalendar({
  month,
  todayDate,
  days,
  onPrevMonth,
  onNextMonth
}: StreakCalendarProps) {
  const { t, formatMonth } = useI18n();
  const grid = getMonthDaysGrid(month);
  const byDate = new Map(days.map((d) => [d.date, d]));

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-serif text-lg font-semibold text-manuscript-ink">
          {formatMonth(month)}
        </h3>
        {(onPrevMonth || onNextMonth) ? (
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={onPrevMonth}
              aria-label={t("Previous month")}
              className="p-1.5 rounded-sm border border-manuscript-border bg-manuscript-bg hover:bg-manuscript-card text-manuscript-ink cursor-pointer"
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={onNextMonth}
              aria-label={t("Next month")}
              className="p-1.5 rounded-sm border border-manuscript-border bg-manuscript-bg hover:bg-manuscript-card text-manuscript-ink cursor-pointer"
            >
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        ) : null}
      </div>

      <div className="grid grid-cols-7 gap-1.5 text-center">
        {WEEKDAYS.map((day) => (
          <div
            key={day}
            className="text-[11px] font-medium uppercase tracking-[0.06em] text-manuscript-muted py-1"
          >
            {t(day)}
          </div>
        ))}

        {grid.map((dateStr, idx) => {
          if (!dateStr) {
            return <div key={`empty-${idx}`} className="aspect-square" />;
          }
          const entry = byDate.get(dateStr);
          const dayNum = Number(dateStr.slice(8, 10));
          const isToday = dateStr === todayDate;

          let cellStyle = 'bg-manuscript-bg/50 border-manuscript-border/40 text-manuscript-muted';
          let title = `${dateStr}`;

          if (entry?.status === 'COMPLETED_ON_TIME') {
            cellStyle = 'bg-manuscript-accent border-manuscript-dark text-manuscript-surface font-semibold';
            title = t('{date} · Kural {number} completed on time', {date: dateStr, number: entry.kuralNumber});
          } else if (entry?.status === 'COMPLETED_LATE') {
            cellStyle = 'bg-manuscript-card border-manuscript-accent text-manuscript-ink font-medium';
            title = t('{date} · Kural {number} completed later ({completed})', {date: dateStr, number: entry.kuralNumber, completed: entry.completedDate ?? ''});
          } else if (entry?.status === 'PENDING') {
            cellStyle = 'bg-manuscript-surface border-dashed border-manuscript-accent text-manuscript-accent';
            title = t('{date} · Kural {number} pending', {date: dateStr, number: entry.kuralNumber});
          } else if (entry?.status === 'TODAY_PENDING') {
            cellStyle = 'bg-manuscript-surface border-manuscript-dark text-manuscript-ink font-semibold';
            title = t("{date} · Today's Kural {number}", {date: dateStr, number: entry.kuralNumber});
          }

          return (
            <div
              key={dateStr}
              title={title}
              className={`aspect-square rounded-sm border flex flex-col items-center justify-center text-xs tabular-nums ${cellStyle} ${
                isToday ? 'ring-1 ring-manuscript-dark ring-offset-1 ring-offset-manuscript-surface' : ''
              }`}
            >
              <span>{dayNum}</span>
              {entry ? (
                <span
                  className={`text-[9px] leading-none mt-0.5 ${
                    entry.status === 'COMPLETED_ON_TIME' ? 'text-manuscript-surface/85' : 'text-manuscript-muted'
                  }`}
                >
                  #{entry.kuralNumber}
                </span>
              ) : null}
            </div>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 pt-2 text-[11px] text-manuscript-muted border-t border-manuscript-border/50">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-3 w-3 rounded-sm bg-manuscript-accent border border-manuscript-dark" />
          {t("On time (streak)")}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-3 w-3 rounded-sm bg-manuscript-card border border-manuscript-accent" />
          {t("Recovered later")}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-3 w-3 rounded-sm bg-manuscript-surface border border-dashed border-manuscript-accent" />
          {t("Pending")}
        </span>
      </div>
    </div>
  );
}
