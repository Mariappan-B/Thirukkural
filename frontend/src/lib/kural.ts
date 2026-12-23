/**
 * Centralised Thirukkural couplet formatting.
 *
 * The canonical Thirukkural couplet has seven whitespace-separated words:
 * four in the first line (eżuttu / அடி) and three in the second.
 *
 * Source text is never rewritten, corrected, or fabricated. When a source
 * couplet has exactly seven whitespace-separated tokens, it is rendered as
 * computed 4 + 3 lines while preserving every token verbatim. Any source
 * couplet that does not have seven tokens is surfaced as SOURCE_FALLBACK and
 * rendered faithfully as its original two source lines so the gap can be
 * audited rather than hidden.
 */

export type KuralFormatStatus = 'STRICT_4_3' | 'SOURCE_FALLBACK' | 'MISSING';

export interface KuralFormatResult {
  status: KuralFormatStatus;
  /** Displayed first line (4 words for strict Kurals). */
  line1: string;
  /** Displayed second line (3 words for strict Kurals). */
  line2: string;
  /** Number of whitespace-separated words in the first displayed line. */
  line1Words: number;
  /** Number of whitespace-separated words in the second displayed line. */
  line2Words: number;
  /** Total whitespace-separated words in the source couplet. */
  totalWords: number;
  /** Original line word counts: [line1Ta, line2Ta]. */
  sourceWordCounts: [number, number];
  /** True only when the source has seven tokens and is rendered as 4 + 3. */
  isStrict: boolean;
}

const STRICT_FIRST_LINE_WORDS = 4;
const STRICT_SECOND_LINE_WORDS = 3;
const STRICT_TOTAL_WORDS = STRICT_FIRST_LINE_WORDS + STRICT_SECOND_LINE_WORDS;

/** Split a line into whitespace-separated tokens without altering token text. */
export function tokenizeKuralLine(value: string | null | undefined): string[] {
  if (typeof value !== 'string') return [];
  const trimmed = value.trim();
  if (!trimmed) return [];
  return trimmed.split(/\s+/);
}

/** True when both source lines contain non-whitespace text. */
export function hasKuralCouplet(
  line1Ta: string | null | undefined,
  line2Ta: string | null | undefined
): boolean {
  return tokenizeKuralLine(line1Ta).length > 0 && tokenizeKuralLine(line2Ta).length > 0;
}

/**
 * Format a Kural into its two display lines.
 *
 * - STRICT_4_3: source has exactly 7 whitespace tokens -> computed 4 + 3.
 * - SOURCE_FALLBACK: source has any other token count -> original lines kept
 *   exactly as provided and flagged for audit.
 * - MISSING: one or both source lines are unavailable.
 */
export function formatKuralCouplet(
  line1Ta: string | null | undefined,
  line2Ta: string | null | undefined
): KuralFormatResult {
  const line1Source = typeof line1Ta === 'string' ? line1Ta : '';
  const line2Source = typeof line2Ta === 'string' ? line2Ta : '';
  const line1Tokens = tokenizeKuralLine(line1Source);
  const line2Tokens = tokenizeKuralLine(line2Source);

  if (line1Tokens.length === 0 || line2Tokens.length === 0) {
    return {
      status: 'MISSING',
      line1: line1Source,
      line2: line2Source,
      line1Words: line1Tokens.length,
      line2Words: line2Tokens.length,
      totalWords: line1Tokens.length + line2Tokens.length,
      sourceWordCounts: [line1Tokens.length, line2Tokens.length],
      isStrict: false
    };
  }

  const allTokens = [...line1Tokens, ...line2Tokens];
  if (allTokens.length === STRICT_TOTAL_WORDS) {
    const first = allTokens.slice(0, STRICT_FIRST_LINE_WORDS);
    const second = allTokens.slice(STRICT_FIRST_LINE_WORDS, STRICT_TOTAL_WORDS);
    return {
      status: 'STRICT_4_3',
      line1: first.join(' '),
      line2: second.join(' '),
      line1Words: first.length,
      line2Words: second.length,
      totalWords: allTokens.length,
      sourceWordCounts: [line1Tokens.length, line2Tokens.length],
      isStrict: true
    };
  }

  return {
    status: 'SOURCE_FALLBACK',
    // Faithful fallback: original source lines are shown without rewriting.
    line1: line1Source.trim(),
    line2: line2Source.trim(),
    line1Words: line1Tokens.length,
    line2Words: line2Tokens.length,
    totalWords: allTokens.length,
    sourceWordCounts: [line1Tokens.length, line2Tokens.length],
    isStrict: false
  };
}
