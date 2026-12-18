'use client';

import { useI18n } from '@/i18n';
import React from 'react';
import Link from 'next/link';
import { ArrowRight, CheckCircle2, Flame, Users } from 'lucide-react';
import type { CircleSummary } from '@/lib/types';
import { PalmLeafCard } from './PalmLeafCard';
import { ReadingProgress } from './ReadingProgress';

export function ReadingCircleCard({ circle }: { circle: CircleSummary }) {
  const { t, formatDate } = useI18n();
  return (
    <Link href={`/together/${circle.id}`} className="block group">
      <PalmLeafCard
        variant="card"
        className="transition-colors group-hover:bg-manuscript-surface/90 h-full flex flex-col justify-between gap-4"
      >
        <div className="space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="font-serif text-xl font-semibold text-manuscript-ink leading-[1.35]">
                {circle.name}
              </h2>
              {circle.description ? (
                <p className="mt-1 text-sm text-manuscript-muted line-clamp-2">{circle.description}</p>
              ) : null}
            </div>
            <span className="shrink-0 text-[11px] uppercase tracking-[0.08em] text-manuscript-accent border border-manuscript-border px-2 py-0.5 rounded-sm bg-manuscript-bg/60">
              {circle.role === 'OWNER' ? t("Owner") : t("Member")}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-manuscript-muted">
            <span className="inline-flex items-center gap-1">
              <Users className="h-3.5 w-3.5 text-manuscript-accent" aria-hidden="true" />
              {circle.memberCount} / {circle.maxMembers} {t("members")}
            </span>
            <span className="inline-flex items-center gap-1">
              <Flame className="h-3.5 w-3.5 text-manuscript-accent" aria-hidden="true" />
              {circle.streak.currentStreak} {t("day group streak")}
            </span>
            <span>{t("Started")} {formatDate(circle.startDate)}</span>
          </div>

          <ReadingProgress
            completed={circle.todayProgress.completedCount}
            total={Math.max(1, circle.todayProgress.eligibleCount)}
            label={t("Today's Kural {number}", {number: circle.currentKuralNumber})}
            sublabel={t('{done} / {total} completed', {done: circle.todayProgress.completedCount, total: circle.todayProgress.eligibleCount})}
          />
        </div>

        <div className="flex items-center justify-between pt-2 border-t border-manuscript-border/60 text-xs">
          <span className="inline-flex items-center gap-1.5 text-manuscript-ink">
            {circle.todayProgress.myCompleted ? (
              <>
                <CheckCircle2 className="h-3.5 w-3.5 text-manuscript-accent" aria-hidden="true" />
                {t("You completed today")}
              </>
            ) : (
              <span className="text-manuscript-muted">{t("Today's reading awaiting you")}</span>
            )}
          </span>
          <span className="inline-flex items-center gap-1 font-medium text-manuscript-accent group-hover:text-manuscript-dark">
            {t("Open")}
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </span>
        </div>
      </PalmLeafCard>
    </Link>
  );
}
