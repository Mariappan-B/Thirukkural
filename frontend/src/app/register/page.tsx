'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { AuthForm, OolaichuvadiPage } from '@/components/oolaichuvadi';
import { useI18n } from '@/i18n';
import { AuthAside } from '../login/AuthAside';

export default function RegisterPage() {
  const { t } = useI18n();
  return (
    <OolaichuvadiPage maxWidth="wide">
      <div className="grid grid-cols-1 lg:grid-cols-[1.05fr_0.95fr] gap-6 lg:gap-10 items-stretch py-2 sm:py-6">
        <div className="hidden lg:block">
          <AuthAside />
        </div>
        <div className="flex flex-col justify-center">
          <AuthForm mode="register" />
          <Link
            href="/"
            className="mt-6 inline-flex items-center justify-center gap-1.5 text-xs font-medium text-manuscript-muted hover:text-manuscript-ink"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            {t('Back to home')}
          </Link>
        </div>
      </div>
    </OolaichuvadiPage>
  );
}
