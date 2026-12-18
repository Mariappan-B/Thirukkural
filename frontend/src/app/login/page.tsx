import React from 'react';
import { AuthForm, OolaichuvadiPage } from '@/components/oolaichuvadi';

export default function LoginPage() {
  return (
    <OolaichuvadiPage maxWidth="reading">
      <div className="py-4 sm:py-10">
        <AuthForm mode="login" />
      </div>
    </OolaichuvadiPage>
  );
}
