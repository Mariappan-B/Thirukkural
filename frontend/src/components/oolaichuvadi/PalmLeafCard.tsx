import React from 'react';

interface PalmLeafCardProps {
  children: React.ReactNode;
  variant?: 'surface' | 'card';
  withBindingHoles?: boolean;
  className?: string;
}

/**
 * Core palm-leaf manuscript container with an engraved double-ruled frame.
 * Optional binding-hole motifs recall traditional bound ஓலைச்சுவடி leaves.
 */
export function PalmLeafCard({
  children,
  variant = 'surface',
  withBindingHoles = false,
  className = ''
}: PalmLeafCardProps) {
  const surfaceClass = variant === 'surface' ? 'oolaichuvadi-surface' : 'oolaichuvadi-card';

  return (
    <div
      className={`oolaichuvadi-leaf leaf-enter rounded-sm ${surfaceClass} ${
        withBindingHoles ? 'px-5 py-5 sm:px-14 sm:py-10' : 'p-5 sm:p-7'
      } ${className}`}
    >
      {withBindingHoles ? (
        <>
          <span
            aria-hidden="true"
            className="hidden sm:block absolute left-4 top-1/2 -translate-y-1/2 h-3.5 w-3.5 rounded-full border border-manuscript-border bg-manuscript-bg/90 shadow-inner"
          />
          <span
            aria-hidden="true"
            className="hidden sm:block absolute right-4 top-1/2 -translate-y-1/2 h-3.5 w-3.5 rounded-full border border-manuscript-border bg-manuscript-bg/90 shadow-inner"
          />
        </>
      ) : null}
      {children}
    </div>
  );
}
