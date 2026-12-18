import React from 'react';
import {useI18n} from '@/i18n';

interface ReadingProgressProps {
  completed: number;
  total: number;
  label?: string;
  sublabel?: string;
  className?: string;
}

export function ReadingProgress({
  completed,
  total,
  label,
  sublabel,
  className = ''
}: ReadingProgressProps) {
  const {t} = useI18n();
  const safeTotal = Math.max(1, total);
  const percent = Math.min(100, Math.round((completed / safeTotal) * 1000) / 10);

  return (
    <div className={`space-y-2 ${className}`}>
      {(label || sublabel) ? (
        <div className="flex items-baseline justify-between gap-3 text-sm">
          <span className="font-medium text-manuscript-ink">{label ? t(label) : ''}</span>
          <span className="text-xs text-manuscript-muted tabular-nums">
            {sublabel ? t(sublabel) : `${completed} / ${total} (${percent}%)`}
          </span>
        </div>
      ) : null}
      <div
        role="progressbar"
        aria-valuenow={completed}
        aria-valuemin={0}
        aria-valuemax={safeTotal}
        aria-label={t(label ?? 'Reading progress')}
        className="h-2 w-full rounded-sm border border-manuscript-border/80 bg-manuscript-bg overflow-hidden"
      >
        <div
          className="h-full bg-manuscript-accent transition-all duration-300"
          style={{ width: `${percent}%` }}
        />
      </div>
    </div>
  );
}
