'use client';
import React from 'react';
import {BookOpen, ExternalLink} from 'lucide-react';
import type {ExplanationItem} from '@/lib/types';
import {useI18n} from '@/i18n';
import {ManuscriptDivider} from './ManuscriptDivider';

export function CommentarySection({explanations}: {explanations: ExplanationItem[]}) {
  const {t} = useI18n();
  return <section aria-label={t('Classical Commentaries')} className="space-y-6">
    {explanations.map((explanation, index) => <div key={explanation.author}>
      {index > 0 && <ManuscriptDivider/>}
      <article className="space-y-3">
        <header className="flex items-center gap-2">
          <BookOpen className="h-4 w-4 text-manuscript-accent" aria-hidden="true"/>
          <h2 lang="ta" className="font-serif text-lg font-semibold text-manuscript-dark">{explanation.authorLabelTa}</h2>
        </header>
        {explanation.textTa && explanation.rightsVerified
          ? <p lang="ta" className="text-[15px] sm:text-base text-manuscript-ink leading-[1.9] whitespace-pre-line sm:pl-6">{explanation.textTa}</p>
          : <div className="sm:ml-6 rounded-sm border border-dashed border-manuscript-border px-4 py-3 text-sm">
              <p>{t('இந்த உரை விரைவில் கிடைக்கும்')}</p>
              {explanation.author === 'MANAKKUDAVAR' && <p className="text-xs mt-1">{t('Permission pending')}</p>}
            </div>}
        <footer className="sm:ml-6 flex flex-wrap gap-x-3 gap-y-1 text-xs text-manuscript-muted">
          <span>{t('Source:')} <a className="underline" href={explanation.sourceUrl} target="_blank" rel="noreferrer">{t(explanation.sourceName)}</a> <ExternalLink className="inline h-3 w-3" aria-hidden="true"/></span>
          <span>{t('Licence:')} <a className="underline" href={explanation.licenseUrl} target="_blank" rel="noreferrer">{t(explanation.licenseName)}</a></span>
          {explanation.shareAlikeRequired && <span>{t('Share-Alike')}</span>}
        </footer>
        {explanation.rightsVerified && <p className="sm:ml-6 text-xs text-manuscript-muted" lang="en">{explanation.attributionText}</p>}
      </article>
    </div>)}
  </section>;
}
