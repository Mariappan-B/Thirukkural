'use client';

import React from 'react';
import { LogoMark, PalmLeafCard, KuralCouplet, ManuscriptDivider } from '@/components/oolaichuvadi';
import { useI18n } from '@/i18n';

export function AuthAside() {
  const { t } = useI18n();
  return (
    <PalmLeafCard variant="surface" withBindingHoles className="h-full flex flex-col justify-center space-y-7">
      <div className="space-y-3">
        <div className="flex items-center gap-3">
          <LogoMark size="lg" />
          <p className="manuscript-eyebrow">{t('Thirukkural Digital Reading Companion')}</p>
        </div>
        <h1 className="font-serif text-3xl sm:text-4xl font-semibold leading-[1.3] text-manuscript-ink">
          {t('A quiet daily ritual')}
        </h1>
        <p className="text-sm sm:text-[15px] text-manuscript-muted leading-[1.9] max-w-md">
          {t('Read one Kural each day, follow your learning journey, keep a gentle streak, and share private circles with the people you love.')}
        </p>
      </div>

      <ManuscriptDivider className="my-0" />

      <div className="space-y-3">
        <p className="text-[11px] uppercase tracking-[0.14em] text-manuscript-accent">
          {t('குறள்')} 1 · {t('அதிகாரம்')} 1
        </p>
        <KuralCouplet
          line1Ta="அகர முதல எழுத்தெல்லாம் ஆதி"
          line2Ta="பகவன் முதற்றே உலகு."
          compact
        />
        <p className="text-center text-xs text-manuscript-muted">
          {t('Invocation to God')}
        </p>
      </div>

      <p className="text-[11px] uppercase tracking-[0.12em] text-manuscript-muted pt-1">
        {t('1,330 Kurals · 133 chapters · 3 sections')}
      </p>
    </PalmLeafCard>
  );
}
