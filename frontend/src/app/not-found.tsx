'use client';
import Link from 'next/link';
import {useI18n} from '@/i18n';
import {OolaichuvadiPage, PalmLeafCard} from '@/components/oolaichuvadi';

export default function NotFound() {
  const {t} = useI18n();
  return <OolaichuvadiPage title={t('Page not found')} maxWidth="reading">
    <PalmLeafCard variant="surface"><p>{t('This page could not be found.')}</p>
      <Link className="underline" href="/">{t('Home')}</Link>
    </PalmLeafCard>
  </OolaichuvadiPage>;
}
