'use client';

import { useI18n } from '@/i18n';
import React from 'react';
import { CheckCircle2, Loader2 } from 'lucide-react';
import type { KuralItem } from '@/lib/types';
import { PalmLeafCard } from './PalmLeafCard';
import { KuralVerse } from './KuralVerse';
import { CommentarySection } from './CommentarySection';
import { ManuscriptDivider } from './ManuscriptDivider';

interface DailyReadingCardProps {
  dayNumber: number;
  assignedDate: string;
  kural: KuralItem;
  completed: boolean;
  completedAt: string | null;
  onMarkAsRead: () => void;
  submitting: boolean;
  badgeText?: string;
  actionLabel?: string;
}

export function DailyReadingCard({
  dayNumber,
  assignedDate,
  kural,
  completed,
  completedAt,
  onMarkAsRead,
  submitting,
  badgeText,
  actionLabel = 'Mark as Read'
}: DailyReadingCardProps) {
  const { t, formatDate } = useI18n();
  return (
    <PalmLeafCard variant="surface" withBindingHoles>
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-manuscript-muted mb-6">
        <span className="manuscript-eyebrow">
          {badgeText ?? t('Day {day} of 1,330', { day: dayNumber })}
        </span>
        <span className="tabular-nums">{formatDate(assignedDate)}</span>
      </div>

      <KuralVerse kural={kural} />

      <ManuscriptDivider />

      <CommentarySection explanations={kural.explanations} />

      <ManuscriptDivider />

      <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
        {completed ? (
          <div className="inline-flex items-center gap-2 text-manuscript-dark bg-manuscript-card/70 border border-manuscript-border rounded-sm px-4 py-2.5 text-sm font-medium w-full sm:w-auto justify-center">
            <CheckCircle2 className="h-4 w-4 text-manuscript-accent shrink-0" aria-hidden="true" />
            <span>
              {t('Completed today')}
              {completedAt ? ` · ${formatDate(completedAt)}` : ''}
            </span>
          </div>
        ) : (
          <button
            type="button"
            onClick={onMarkAsRead}
            disabled={submitting}
            className="btn btn-primary w-full sm:w-auto px-6 py-3"
          >
            {submitting ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
            )}
            <span>{submitting ? t('Saving…') : t(actionLabel)}</span>
          </button>
        )}

        <p className="text-xs text-manuscript-muted text-center sm:text-right leading-relaxed max-w-xs">
          {completed
            ? t('Your reading is recorded on the manuscript ledger.')
            : t('Press explicitly after reading to record completion.')}
        </p>
      </div>
    </PalmLeafCard>
  );
}
