'use client';

import { useI18n } from '@/i18n';
import React from 'react';
import { Check, ChevronLeft, ChevronRight, Lock } from 'lucide-react';
import { getMonthDaysGrid } from '@/lib/format';

export type CalendarDayStatus =
  | 'COMPLETED_ON_TIME'
  | 'COMPLETED_LATE'
  | 'PENDING'
  | 'TODAY_PENDING'
  | 'MISSED'
  | 'FUTURE'
  | 'BEFORE_JOURNEY'
  | 'NO_ASSIGNMENT';

export interface CalendarDayEntry {
  date: string;
  kuralNumber: number | null;
  status: CalendarDayStatus;
  completedDate: string | null;
  isToday?: boolean;
  isFuture?: boolean;
  assignmentId?: string | null;
}

interface StreakCalendarProps {
  month: string;
  todayDate: string;
  days: CalendarDayEntry[];
  onPrevMonth?: () => void;
  onNextMonth?: () => void;
  selectedDate?: string | null;
  onSelectDate?: (date: string) => void;
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function StreakCalendar({
  month,
  todayDate,
  days,
  onPrevMonth,
  onNextMonth,
  selectedDate,
  onSelectDate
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
              className="p-1.5 rounded-sm border border-manuscript-border bg-manuscript-bg hover:bg-manuscript-card text-manuscript-ink cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-manuscript-dark"
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={onNextMonth}
              aria-label={t("Next month")}
              className="p-1.5 rounded-sm border border-manuscript-border bg-manuscript-bg hover:bg-manuscript-card text-manuscript-ink cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-manuscript-dark"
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
          const status = entry?.status;
          const isToday = entry?.isToday ?? dateStr === todayDate;
          const isSelected = selectedDate === dateStr;
          const kuralNumber = entry?.kuralNumber ?? null;

          let cellStyle = 'bg-transparent border-manuscript-border/30 text-manuscript-muted/60';
          let label = `${dateStr}`;
          let icon: React.ReactNode = null;
          let verseNumberClass = 'text-manuscript-muted';

          if (status === 'COMPLETED_ON_TIME') {
            cellStyle = 'bg-manuscript-accent border-manuscript-dark text-manuscript-surface font-semibold';
            label = t('{date} · Kural {number} completed on time', {date: dateStr, number: kuralNumber ?? ''});
            icon = <Check className="h-3 w-3" aria-hidden="true" />;
            verseNumberClass = 'text-manuscript-surface/85';
          } else if (status === 'COMPLETED_LATE') {
            cellStyle = 'bg-manuscript-card border-manuscript-accent text-manuscript-ink font-medium';
            label = t('{date} · Kural {number} completed later ({completed})', {date: dateStr, number: kuralNumber ?? '', completed: entry?.completedDate ?? ''});
            icon = <Check className="h-3 w-3 text-manuscript-accent" aria-hidden="true" />;
          } else if (status === 'TODAY_PENDING') {
            cellStyle = 'bg-manuscript-surface border-manuscript-dark text-manuscript-ink font-semibold';
            label = t("{date} · Today's Kural {number}", {date: dateStr, number: kuralNumber ?? ''});
            icon = <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-manuscript-accent" />;
          } else if (status === 'PENDING' || status === 'MISSED') {
            cellStyle = 'bg-manuscript-bg/40 border-manuscript-border text-manuscript-muted';
            label = kuralNumber
              ? t('{date} · Kural {number} missed', {date: dateStr, number: kuralNumber})
              : t('{date} · Missed reading', {date: dateStr});
            icon = <Lock className="h-3 w-3" aria-hidden="true" />;
          } else if (status === 'FUTURE') {
            label = t('{date} · Future reading', {date: dateStr});
          } else if (status === 'BEFORE_JOURNEY') {
            label = t('{date} · Before your journey began', {date: dateStr});
          } else if (status === 'NO_ASSIGNMENT') {
            label = t('{date} · No reading assigned', {date: dateStr});
          } else {
            label = t('{date} · No reading assigned', {date: dateStr});
          }

          const cellClass = `relative aspect-square w-full rounded-sm border flex flex-col items-center justify-center text-xs tabular-nums transition-colors ${cellStyle} ${
            isToday ? 'ring-1 ring-manuscript-dark ring-offset-1 ring-offset-manuscript-surface' : ''
          } ${
            isSelected ? 'outline-2 outline-offset-2 outline-manuscript-dark' : ''
          } ${onSelectDate ? 'cursor-pointer hover:brightness-95' : ''}`;

          const inner = (
            <>
              <span>{dayNum}</span>
              {icon ? <span className="mt-0.5 leading-none">{icon}</span> : null}
              {entry && kuralNumber !== null ? (
                <span className={`text-[9px] leading-none mt-0.5 ${verseNumberClass}`}>
                  #{kuralNumber}
                </span>
              ) : null}
            </>
          );

          return onSelectDate ? (
            <button
              key={dateStr}
              type="button"
              aria-label={label}
              aria-pressed={isSelected}
              title={label}
              onClick={() => onSelectDate(dateStr)}
              className={cellClass}
            >
              {inner}
            </button>
          ) : (
            <div key={dateStr} role="img" aria-label={label} title={label} className={cellClass}>
              {inner}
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
          <span className="h-3 w-3 rounded-sm bg-manuscript-bg/40 border border-manuscript-border" />
          {t("Missed")}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-3 w-3 rounded-sm bg-manuscript-surface border border-manuscript-dark" />
          {t("Today")}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-3 w-3 rounded-sm bg-transparent border border-manuscript-border/40" />
          {t("Future")}
        </span>
      </div>
    </div>
  );
}
