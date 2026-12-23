import React from 'react';

type LogoMarkSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl';

const sizeClasses: Record<LogoMarkSize, string> = {
  xs: 'h-5 w-5 text-[13px]',
  sm: 'h-8 w-8 text-base',
  md: 'h-9 w-9 text-base sm:h-10 sm:w-10 sm:text-lg',
  lg: 'h-12 w-12 text-xl sm:h-14 sm:w-14 sm:text-2xl',
  xl: 'h-16 w-16 text-3xl sm:h-20 sm:w-20 sm:text-4xl'
};

interface LogoMarkProps {
  size?: LogoMarkSize;
  className?: string;
}

/**
 * The canonical Oolaichuvadi mark: the Tamil letter ழ (zha) engraved on a
 * palm-leaf tablet. Used everywhere the brand appears, including the app
 * shell, mobile navigation, landing hero, auth pages, and favicon.
 */
export function LogoMark({ size = 'md', className = '' }: LogoMarkProps) {
  return (
    <span
      aria-hidden="true"
      lang="ta"
      data-logo-mark="zha"
      className={`relative inline-flex shrink-0 select-none items-center justify-center rounded-sm border border-manuscript-accent bg-manuscript-surface font-serif font-bold leading-none text-manuscript-dark shadow-[inset_0_0_0_2px_rgba(233,217,181,0.9),inset_0_0_0_3px_rgba(169,139,94,0.55)] ${sizeClasses[size]} ${className}`}
    >
      ழ
    </span>
  );
}
