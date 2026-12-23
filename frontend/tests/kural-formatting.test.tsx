// Environment is jsdom (configured in vitest.config) for component rendering;
// the Node fs APIs remain available for reading the source corpus.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import React from 'react';
import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { formatKuralCouplet, hasKuralCouplet, tokenizeKuralLine } from '@/lib/kural';
import { KuralCouplet } from '@/components/oolaichuvadi/KuralCouplet';

interface SourceKural {
  number: number;
  line1Ta: string;
  line2Ta: string;
}

const sourceKurals = JSON.parse(
  readFileSync(resolve(process.cwd(), '../backend/data/kurals.json'), 'utf8')
) as SourceKural[];

describe('centralised Kural formatting', () => {
  it('splits any seven-token source couplet into exactly 4 + 3 words without rewriting text', () => {
    const result = formatKuralCouplet(
      'அகர முதல எழுத்தெல்லாம் ஆதி',
      'பகவன் முதற்றே உலகு.'
    );
    expect(result.status).toBe('STRICT_4_3');
    expect(result.isStrict).toBe(true);
    expect(result.line1).toBe('அகர முதல எழுத்தெல்லாம் ஆதி');
    expect(result.line2).toBe('பகவன் முதற்றே உலகு.');
    expect(result.line1Words).toBe(4);
    expect(result.line2Words).toBe(3);
    expect(result.sourceWordCounts).toEqual([4, 3]);
  });

  it('re-flows a 5 + 2 seven-token source into 4 + 3 while preserving every token exactly', () => {
    const result = formatKuralCouplet(
      'ஒன்று இரண்டு மூன்று நான்கு ஐந்து',
      'ஆறு ஏழு'
    );
    expect(result.status).toBe('STRICT_4_3');
    expect(result.line1).toBe('ஒன்று இரண்டு மூன்று நான்கு');
    expect(result.line2).toBe('ஐந்து ஆறு ஏழு');
    expect(result.line1Words).toBe(4);
    expect(result.line2Words).toBe(3);
  });

  it('preserves original Tamil characters, punctuation and spacing inside tokens', () => {
    const line1 = 'அகர முதல எழுத்தெல்லாம் ஆதி';
    const line2 = 'பகவன் முதற்றே உலகு.';
    const result = formatKuralCouplet(line1, line2);
    expect([...result.line1.split(' '), ...result.line2.split(' ')]).toEqual([
      ...tokenizeKuralLine(line1),
      ...tokenizeKuralLine(line2)
    ]);
    expect(result.line2.endsWith('உலகு.')).toBe(true);
  });

  it('falls back faithfully instead of rewriting non-seven-word source couplets', () => {
    const line1 = 'மற் றெவ்வுயிர் யாவையும் தாம் உளவாக்கலும்';
    const line2 = 'தமக்கு உணவாக்குதல் என்றும்';
    const result = formatKuralCouplet(line1, line2);
    expect(result.status).toBe('SOURCE_FALLBACK');
    expect(result.isStrict).toBe(false);
    expect(result.line1).toBe(line1);
    expect(result.line2).toBe(line2);
    expect(result.totalWords).toBe(8);
    expect(result.sourceWordCounts).toEqual([5, 3]);
  });

  it('marks missing couplets and detects availability', () => {
    expect(hasKuralCouplet('', null)).toBe(false);
    expect(hasKuralCouplet('அகர முதல', 'பகவன்')).toBe(true);
    expect(formatKuralCouplet(null, 'பகவன்').status).toBe('MISSING');
  });

  it('renders strict couplets with audit metadata and 4 + 3 visible lines', () => {
    const { container } = render(
      React.createElement(KuralCouplet, {
        line1Ta: 'அகர முதல எழுத்தெல்லாம் ஆதி',
        line2Ta: 'பகவன் முதற்றே உலகு.'
      })
    );
    const quote = container.querySelector('blockquote');
    expect(quote?.getAttribute('data-kural-format')).toBe('STRICT_4_3');
    expect(quote?.getAttribute('data-kural-line1-words')).toBe('4');
    expect(quote?.getAttribute('data-kural-line2-words')).toBe('3');
    const wrapper = container.querySelector('blockquote > .kural-couplet__lines');
    expect(wrapper).toBeTruthy();
    const lines = [...container.querySelectorAll('.kural-line')].map((node) => node.textContent);
    expect(lines).toEqual([
      'அகர முதல எழுத்தெல்லாம் ஆதி',
      'பகவன் முதற்றே உலகு.'
    ]);
    const renderedLines = [...(wrapper?.querySelectorAll('.kural-line') ?? [])];
    expect(renderedLines).toHaveLength(2);
    expect(renderedLines[0].textContent).toBe(lines[0]);
    expect(renderedLines[1].textContent).toBe(lines[1]);
    expect(renderedLines[0].className).not.toMatch(/text-center/);
    expect(renderedLines[1].className).not.toMatch(/text-center/);
  });

  it('renders source exceptions verbatim with fallback metadata', () => {
    const line1 = 'அகர முதல எழுத்தெல்லாம் ஆதி 30';
    const line2 = 'பகவன் முதற்றே உலகு.';
    const { container } = render(
      React.createElement(KuralCouplet, { line1Ta: line1, line2Ta: line2 })
    );
    const quote = container.querySelector('blockquote');
    expect(quote?.getAttribute('data-kural-format')).toBe('SOURCE_FALLBACK');
    const wrapper = container.querySelector('blockquote > .kural-couplet__lines');
    expect(wrapper).toBeTruthy();
    const renderedLines = [...(wrapper?.querySelectorAll('.kural-line') ?? [])];
    expect(renderedLines).toHaveLength(2);
    expect(renderedLines.map((node) => node.textContent)).toEqual([line1, line2]);
    expect(renderedLines[0].className).toContain('kural-line--fallback');
    expect(renderedLines[1].className).toContain('kural-line--fallback');
  });

  it('audits all 1,330 source Kurals and records every non-7-word exception without alteration', () => {
    expect(sourceKurals).toHaveLength(1330);

    const strict: number[] = [];
    const exceptions: number[] = [];
    const splitCounts: Record<string, number> = {};

    for (const kural of sourceKurals) {
      const result = formatKuralCouplet(kural.line1Ta, kural.line2Ta);
      const tokens1 = tokenizeKuralLine(kural.line1Ta);
      const tokens2 = tokenizeKuralLine(kural.line2Ta);
      if (result.status === 'STRICT_4_3') {
        strict.push(kural.number);
        // The source corpus already splits every strict couplet naturally as 4 + 3.
        expect(tokens1).toHaveLength(4);
        expect(tokens2).toHaveLength(3);
        expect(result.line1).toBe(tokens1.join(' '));
        expect(result.line2).toBe(tokens2.join(' '));
        expect(result.line1.split(' ')).toHaveLength(4);
        expect(result.line2.split(' ')).toHaveLength(3);
        expect([...result.line1.split(' '), ...result.line2.split(' ')]).toEqual([
          ...tokens1,
          ...tokens2
        ]);
      } else {
        exceptions.push(kural.number);
        expect(result.status).toBe('SOURCE_FALLBACK');
        expect(result.line1).toBe(kural.line1Ta.trim());
        expect(result.line2).toBe(kural.line2Ta.trim());
        const split = `${tokens1.length}+${tokens2.length}`;
        splitCounts[split] = (splitCounts[split] ?? 0) + 1;
      }
    }

    expect(strict).toHaveLength(1243);
    expect(exceptions).toHaveLength(87);
    expect(strict.length + exceptions.length).toBe(1330);
    expect(new Set([...strict, ...exceptions]).size).toBe(1330);
    expect(splitCounts).toEqual({
      '5+3': 59,
      '4+4': 20,
      '6+3': 3,
      '5+4': 2,
      '4+5': 1,
      '3+3': 2
    });
    expect(exceptions).toEqual([
      30, 31, 34, 39, 42, 48, 49, 55, 60, 65, 66, 70, 74, 79, 82, 93, 97, 134, 143, 196,
      205, 211, 244, 250, 266, 311, 319, 328, 330, 332, 334, 338, 342, 346, 347, 361, 392,
      398, 399, 408, 417, 450, 466, 509, 518, 520, 530, 532, 542, 577, 591, 607, 656, 659,
      670, 685, 690, 758, 791, 796, 821, 834, 895, 908, 938, 950, 952, 956, 960, 967, 976,
      988, 1081, 1098, 1105, 1117, 1129, 1130, 1192, 1206, 1237, 1259, 1282, 1284, 1301,
      1307, 1313
    ]);
  });
});
