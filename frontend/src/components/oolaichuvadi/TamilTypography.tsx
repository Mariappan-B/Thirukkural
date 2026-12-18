import React from 'react';

interface TamilHeadingProps {
  children: React.ReactNode;
  subtitle?: string;
  as?: 'h1' | 'h2' | 'h3';
  className?: string;
}

export function TamilHeading({ children, subtitle, as = 'h1', className = '' }: TamilHeadingProps) {
  const Tag = as;
  const sizeClass =
    as === 'h1'
      ? 'text-2xl sm:text-3xl font-semibold tracking-tight'
      : as === 'h2'
        ? 'text-xl sm:text-2xl font-semibold'
        : 'text-lg font-medium';

  return (
    <div className={className}>
      <Tag className={`font-serif text-manuscript-ink leading-[1.45] ${sizeClass}`}>
        {children}
      </Tag>
      {subtitle ? (
        <p className="mt-1 text-sm text-manuscript-muted leading-relaxed">{subtitle}</p>
      ) : null}
    </div>
  );
}

export function TamilLabel({
  children,
  className = ''
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <span className={`text-xs font-medium uppercase tracking-[0.08em] text-manuscript-muted ${className}`}>
      {children}
    </span>
  );
}

export function TamilBody({
  children,
  className = ''
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <p className={`text-[15px] sm:text-base text-manuscript-ink leading-[1.85] ${className}`}>
      {children}
    </p>
  );
}
