import React from 'react';
import { AppShell } from './AppShell';

interface OolaichuvadiPageProps {
  children: React.ReactNode;
  title?: string;
  subtitle?: string;
  eyebrow?: string;
  maxWidth?: 'reading' | 'wide';
  action?: React.ReactNode;
}

export function OolaichuvadiPage({
  children,
  title,
  subtitle,
  eyebrow,
  maxWidth = 'reading',
  action
}: OolaichuvadiPageProps) {
  const widthClass = maxWidth === 'reading' ? 'max-w-3xl' : 'max-w-5xl';

  return (
    <AppShell>
      <div className={`mx-auto w-full ${widthClass} px-4 py-7 sm:px-6 sm:py-11`}>
        {(title || eyebrow || action) ? (
          <header className="mb-7 sm:mb-10 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div className="min-w-0">
              {eyebrow ? (
                <p className="manuscript-eyebrow mb-2 flex items-center gap-2.5">
                  <span aria-hidden="true" className="h-px w-6 bg-manuscript-accent/70" />
                  {eyebrow}
                </p>
              ) : null}
              {title ? (
                <h1 className="font-serif text-[1.7rem] sm:text-4xl font-semibold tracking-[-0.01em] text-manuscript-ink leading-[1.35]">
                  {title}
                </h1>
              ) : null}
              {subtitle ? (
                <p className="mt-2 max-w-2xl text-sm text-manuscript-muted leading-[1.8]">{subtitle}</p>
              ) : null}
            </div>
            {action ? <div className="shrink-0 pb-0.5">{action}</div> : null}
          </header>
        ) : null}
        {children}
      </div>
    </AppShell>
  );
}
