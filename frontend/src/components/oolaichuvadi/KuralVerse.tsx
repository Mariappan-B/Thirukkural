'use client';

import { useI18n } from '@/i18n';
import React from 'react';
import Link from 'next/link';
import { ExternalLink } from 'lucide-react';
import type { KuralItem } from '@/lib/types';
import { hasKuralCouplet } from '@/lib/kural';
import { KuralCouplet } from './KuralCouplet';

interface KuralVerseProps {
  kural: Pick<KuralItem, 'number' | 'line1Ta' | 'line2Ta' | 'section' | 'chapter' | 'sourceUrl' | 'contentStatus'>;
  compact?: boolean;
  linkToDetail?: boolean;
  /** Hide the section/chapter metadata row when the surrounding card already shows it. */
  hideMeta?: boolean;
}

/**
 * Displays the Kural identification, section and chapter, and the couplet through
 * the centralised KuralCouplet renderer. All Kural locations use this component
 * or KuralCouplet directly so the two-line 4 + 3 presentation is consistent.
 */
export function KuralVerse({
  kural,
  compact = false,
  linkToDetail = false,
  hideMeta = false
}: KuralVerseProps) {
  const { t } = useI18n();
  const hasCouplet = hasKuralCouplet(kural.line1Ta, kural.line2Ta);

  const verseContent = hasCouplet ? (
    <KuralCouplet line1Ta={kural.line1Ta} line2Ta={kural.line2Ta} compact={compact} />
  ) : (
    <div className="text-center py-5 px-4 border border-dashed border-manuscript-border bg-manuscript-bg/45">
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
    <div className={compact ? 'space-y-3' : 'space-y-5'}>
      {!hideMeta ? (
        <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-[11px] sm:text-xs text-manuscript-muted">
          <span className="font-semibold uppercase tracking-[0.16em] text-manuscript-accent">
            {t("குறள்")} {kural.number}
          </span>
          <span aria-hidden="true" className="h-1 w-1 rotate-45 bg-manuscript-border inline-block" />
          <span lang="ta">{kural.section.nameTa}</span>
          <span aria-hidden="true" className="h-1 w-1 rotate-45 bg-manuscript-border inline-block" />
          <span>
            {t("அதிகாரம்")} {kural.chapter.number}:{' '}
            <span lang="ta" className="font-serif text-manuscript-ink">
              {kural.chapter.nameTa}
            </span>
          </span>
        </div>
      ) : null}

      {linkToDetail ? (
        <Link
          href={`/library/${kural.number}`}
          className="block transition-opacity hover:opacity-80 focus-visible:rounded-sm"
        >
          {verseContent}
        </Link>
      ) : (
        verseContent
      )}
    </div>
  );
}
