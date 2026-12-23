'use client';

import React from 'react';
import { BookOpen, ExternalLink } from 'lucide-react';
import type { ExplanationItem } from '@/lib/types';
import { useI18n } from '@/i18n';
import { ManuscriptDivider } from './ManuscriptDivider';

export function CommentarySection({ explanations }: { explanations: ExplanationItem[] }) {
  const { t } = useI18n();
  return (
    <section aria-label={t('Classical Commentaries')} className="space-y-6">
      {explanations.map((explanation, index) => (
        <div key={explanation.author}>
          {index > 0 && <ManuscriptDivider />}
          <article className="space-y-3">
            <header className="flex items-center gap-3">
              <span
                aria-hidden="true"
                className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-manuscript-border/80 bg-manuscript-bg/60 text-[11px] font-semibold text-manuscript-accent"
              >
                {index + 1}
              </span>
              <h2 lang="ta" className="font-serif text-lg sm:text-xl font-semibold text-manuscript-dark">
                {explanation.authorLabelTa}
              </h2>
              <BookOpen className="ml-auto h-3.5 w-3.5 text-manuscript-accent/70" aria-hidden="true" />
            </header>

            {explanation.textTa && explanation.rightsVerified ? (
              <p
                lang="ta"
                className="text-[15px] sm:text-base text-manuscript-ink leading-[1.95] whitespace-pre-line border-l border-manuscript-border/70 pl-4 sm:pl-5"
              >
                {explanation.textTa}
              </p>
            ) : (
              <div className="sm:ml-10 rounded-sm border border-dashed border-manuscript-border/90 bg-manuscript-bg/30 px-4 py-3.5 text-sm">
                <p className="text-manuscript-muted">{t('இந்த உரை விரைவில் கிடைக்கும்')}</p>
                {explanation.author === 'MANAKKUDAVAR' && (
                  <p className="text-xs mt-1 text-manuscript-muted/85">{t('Permission pending')}</p>
                )}
              </div>
            )}

            <footer className="sm:ml-10 space-y-1.5 pt-1 text-[11px] text-manuscript-muted">
              <div className="flex flex-wrap gap-x-4 gap-y-1">
                <span>
                  {t('Source:')}{' '}
                  <a
                    className="underline decoration-manuscript-border underline-offset-4 hover:text-manuscript-dark"
                    href={explanation.sourceUrl}
                    target="_blank"
                    rel="noreferrer"
                  >
                    {t(explanation.sourceName)}
                  </a>{' '}
                  <ExternalLink className="inline h-3 w-3" aria-hidden="true" />
                </span>
                <span>
                  {t('Licence:')}{' '}
                  <a
                    className="underline decoration-manuscript-border underline-offset-4 hover:text-manuscript-dark"
                    href={explanation.licenseUrl}
                    target="_blank"
                    rel="noreferrer"
                  >
                    {t(explanation.licenseName)}
                  </a>
                </span>
                {explanation.shareAlikeRequired && <span>{t('Share-Alike')}</span>}
              </div>
              {explanation.rightsVerified && (
                <p lang="en" className="text-manuscript-muted/90">
                  {explanation.attributionText}
                </p>
              )}
            </footer>
          </article>
        </div>
      ))}
    </section>
  );
}
