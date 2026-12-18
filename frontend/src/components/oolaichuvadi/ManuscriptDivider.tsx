import React from 'react';

interface ManuscriptDividerProps {
  ornament?: boolean;
  className?: string;
}

/**
 * Subtle engraved hairline separator recalling Tamil palm-leaf manuscript borders.
 */
export function ManuscriptDivider({ ornament = true, className = '' }: ManuscriptDividerProps) {
  if (!ornament) {
    return <hr className={`border-0 border-t border-manuscript-border/70 ${className}`} />;
  }

  return (
    <div
      role="separator"
      aria-hidden="true"
      className={`flex items-center gap-3 my-6 ${className}`}
    >
      <span className="h-px flex-1 bg-manuscript-border/70" />
      <span className="inline-flex items-center gap-1.5 text-manuscript-accent/80 select-none">
        <span className="h-1.5 w-1.5 rounded-full border border-manuscript-accent/70" />
        <span className="h-2 w-2 rotate-45 border border-manuscript-accent/80" />
        <span className="h-1.5 w-1.5 rounded-full border border-manuscript-accent/70" />
      </span>
      <span className="h-px flex-1 bg-manuscript-border/70" />
    </div>
  );
}
