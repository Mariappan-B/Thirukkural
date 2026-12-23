'use client';

import React, { useEffect, useLayoutEffect, useRef } from 'react';
import { formatKuralCouplet } from '@/lib/kural';

interface KuralCoupletProps {
  line1Ta: string | null | undefined;
  line2Ta: string | null | undefined;
  /** Smaller variant used in dense or supporting contexts. */
  compact?: boolean;
  className?: string;
}

const useIsomorphicLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;

/**
 * The single rendering surface for every Thirukkural couplet in the app.
 *
 * Both lines live in one inline-block wrapper that is centred as a unit, so
 * the two lines always begin at the exact same left horizontal position while
 * the couplet itself remains centred in its card. Each line is kept unbroken
 * on one physical line; the component measures the rendered lines and scales
 * the shared font size down so neither line ever wraps or overflows.
 *
 * Source text is never rewritten. Seven-whitespace-token Kurals are computed
 * into 4 + 3 words; audited source exceptions keep their original two source
 * lines verbatim. Audit metadata is exposed on the blockquote.
 */
export function KuralCouplet({
  line1Ta,
  line2Ta,
  compact = false,
  className = ''
}: KuralCoupletProps) {
  const result = formatKuralCouplet(line1Ta, line2Ta);
  const rootRef = useRef<HTMLQuoteElement>(null);
  const line1Ref = useRef<HTMLSpanElement>(null);
  const line2Ref = useRef<HTMLSpanElement>(null);

  useIsomorphicLayoutEffect(() => {
    if (result.status === 'MISSING') return;
    const root = rootRef.current;
    const line1 = line1Ref.current;
    const line2 = line2Ref.current;
    if (!root || !line1 || !line2) return;

    let cancelled = false;
    let frame = 0;

    const fitLines = () => {
      if (cancelled) return;
      // Reset to the stylesheet's responsive base size before measuring.
      root.style.removeProperty('font-size');
      const available = root.clientWidth;
      if (available <= 0) return;
      const computed = Number.parseFloat(window.getComputedStyle(root).fontSize);
      const baseSize = Number.isFinite(computed) && computed > 0 ? computed : 16;

      let widest = 0;
      for (const line of [line1, line2]) {
        const width = Math.max(line.scrollWidth, line.getBoundingClientRect().width);
        if (width > widest) widest = width;
      }

      if (widest > available) {
        // A small safety margin guards against sub-pixel rounding at the edge.
        const scaled = Math.max(8, baseSize * (available / widest) * 0.985);
        if (scaled < baseSize * 0.999) {
          root.style.fontSize = `${scaled}px`;
        }
      }
    };

    const scheduleFit = () => {
      window.cancelAnimationFrame(frame);
      frame = window.requestAnimationFrame(fitLines);
    };

    fitLines();
    const observer =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(scheduleFit) : null;
    observer?.observe(root);
    if (document.fonts?.ready) {
      void document.fonts.ready.then(scheduleFit).catch(() => undefined);
    }
    window.addEventListener('resize', scheduleFit);
    return () => {
      cancelled = true;
      window.cancelAnimationFrame(frame);
      observer?.disconnect();
      window.removeEventListener('resize', scheduleFit);
    };
  }, [result.status, result.line1, result.line2, compact]);

  if (result.status === 'MISSING') return null;

  const lineClass = result.isStrict ? 'kural-line' : 'kural-line kural-line--fallback';

  return (
    <blockquote
      ref={rootRef}
      lang="ta"
      data-kural-format={result.status}
      data-kural-line1-words={result.line1Words}
      data-kural-line2-words={result.line2Words}
      data-kural-total-words={result.totalWords}
      className={`kural-couplet font-serif text-manuscript-ink text-center ${
        compact ? 'kural-couplet--compact' : ''
      } ${className}`}
    >
      <span className="kural-couplet__lines">
        <span ref={line1Ref} className={`block ${lineClass}`}>
          {result.line1}
        </span>
        <span ref={line2Ref} className={`block mt-1.5 sm:mt-2 ${lineClass}`}>
          {result.line2}
        </span>
      </span>
    </blockquote>
  );
}
