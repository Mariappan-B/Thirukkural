'use client';
import {useI18n} from '@/i18n';
import {OolaichuvadiPage, ManuscriptError} from '@/components/oolaichuvadi';

export default function ErrorPage({reset}: {error: Error; reset: () => void}) {
  const {t} = useI18n();
  return <OolaichuvadiPage title={t('Something went wrong. Please try again.')} maxWidth="reading">
    <ManuscriptError message={t('Something went wrong. Please try again.')} onRetry={reset}/>
  </OolaichuvadiPage>;
}
