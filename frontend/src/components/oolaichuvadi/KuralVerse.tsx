'use client';

import { useI18n } from '@/i18n';
import React from 'react';
import Link from 'next/link';
import { ExternalLink } from 'lucide-react';
import type { KuralItem } from '@/lib/types';

interface KuralVerseProps {
  kural: Pick<KuralItem, 'number' | 'line1Ta' | 'line2Ta' | 'section' | 'chapter' | 'sourceUrl' | 'contentStatus'>;
  compact?: boolean;
  linkToDetail?: boolean;
}

/**
 * Renders the central two-line Thirukkural couplet in Noto Serif Tamil
 * with generous line height so Tamil vowel signs never clip or collide.
 */
export function KuralVerse({ kural, compact = false, linkToDetail = false }: KuralVerseProps) {
  const { t } = useI18n();
  const hasCouplet = Boolean(kural.line1Ta?.trim() && kural.line2Ta?.trim());

  const verseContent = hasCouplet ? (
    <blockquote
      lang="ta"
      className={`font-serif text-manuscript-ink text-center ${
        compact
          ? 'text-lg sm:text-xl leading-[1.9]'
          : 'text-xl sm:text-[26px] md:text-[28px] leading-[1.95] sm:leading-[2.05]'
      }`}
    >
      <span className="block">{kural.line1Ta}</span>
      <span className="block mt-1">{kural.line2Ta}</span>
    </blockquote>
  ) : (
    <div className="text-center py-4 px-3 border border-dashed border-manuscript-border rounded-sm bg-manuscript-bg/50">
      <p className="font-serif text-base sm:text-lg text-manuscript-ink leading-[1.75]">
        {t('இந்தக் குறள் விரைவில் கிடைக்கும்')}
      </p>
      <a
        href={kural.sourceUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="mt-3 inline-flex items-center gap-1.5 text-xs font-medium text-manuscript-accent hover:text-manuscript-dark underline underline-offset-4"
      >
        {t('Source:')} {kural.number}
        <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
      </a>
    </div>
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-xs sm:text-sm text-manuscript-muted">
        <span className="font-semibold text-manuscript-accent tracking-wide">
          {t("குறள்")} {kural.number}
        </span>
        <span aria-hidden="true" className="text-manuscript-border">•</span>
        <span>{kural.section.nameTa}</span>
        <span aria-hidden="true" className="text-manuscript-border">•</span>
        <span>
          {t("அதிகாரம்")} {kural.chapter.number}: {kural.chapter.nameTa}
        </span>
      </div>

      {linkToDetail ? (
        <Link href={`/library/${kural.number}`} className="block hover:opacity-85 transition-opacity">
          {verseContent}
        </Link>
      ) : (
        verseContent
      )}

    </div>
  );
}
