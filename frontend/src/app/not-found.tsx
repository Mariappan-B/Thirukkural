'use client';

import Link from 'next/link';
import { useI18n } from '@/i18n';
import { OolaichuvadiPage, PalmLeafCard } from '@/components/oolaichuvadi';

export default function NotFound() {
  const { t } = useI18n();
  return (
    <OolaichuvadiPage title={t('Page not found')} maxWidth="reading">
      <PalmLeafCard variant="surface" withBindingHoles className="text-center space-y-4 py-10">
        <p className="text-sm text-manuscript-muted leading-relaxed">
          {t('This page could not be found.')}
        </p>
        <Link href="/" className="btn btn-primary btn-sm">
          {t('Home')}
        </Link>
      </PalmLeafCard>
    </OolaichuvadiPage>
  );
}
