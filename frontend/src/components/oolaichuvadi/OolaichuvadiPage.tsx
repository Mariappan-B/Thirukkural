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
      <div className={`mx-auto w-full ${widthClass} px-4 sm:px-6 py-6 sm:py-10`}>
        {(title || eyebrow || action) ? (
          <header className="mb-6 sm:mb-8 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between border-b border-manuscript-border/60 pb-4">
            <div>
              {eyebrow ? (
                <p className="text-xs font-medium uppercase tracking-[0.12em] text-manuscript-accent mb-1">
                  {eyebrow}
                </p>
              ) : null}
              {title ? (
                <h1 className="font-serif text-2xl sm:text-3xl font-semibold text-manuscript-ink leading-[1.4]">
                  {title}
                </h1>
              ) : null}
              {subtitle ? (
                <p className="mt-1 text-sm text-manuscript-muted leading-relaxed">{subtitle}</p>
              ) : null}
            </div>
            {action ? <div className="shrink-0">{action}</div> : null}
          </header>
        ) : null}
        {children}
      </div>
    </AppShell>
  );
}
