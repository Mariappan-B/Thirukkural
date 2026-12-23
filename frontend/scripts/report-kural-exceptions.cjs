/*
 * Generates docs/kural-source-exceptions.md for every source Kural whose
 * whitespace token count differs from seven.
 *
 * The source corpus is never modified (this script only reads it and writes
 * the Markdown report). Each exception is given a PRELIMINARY manual
 * classification by inspecting the actual source lines:
 *  - source-formatting irregularity: whitespace appears to split a lexical or
 *    sandhi form into detached fragments (for example "க்கும்", "ம்", "ட", "வூர்").
 *  - traditional verse structure (provisional): the source uses natural words
 *    and sandhi/compound forms whose whitespace count differs from the
 *    traditional 4 + 3 சீர் structure (whitespace words are not assumed to
 *    equal சீர்).
 *
 * Both classifications are provisional editorial observations, NOT scholarly
 * verdicts. Every classification requires confirmation by a qualified Tamil
 * scholar before any editorial decision or source change is made.
 *
 * Usage: node scripts/report-kural-exceptions.cjs
 */
const fs = require('node:fs');
const path = require('node:path');

const dataPath = path.resolve(__dirname, '../../backend/data/kurals.json');
const outputPath = path.resolve(__dirname, '../../docs/kural-source-exceptions.md');

const raw = JSON.parse(fs.readFileSync(dataPath, 'utf8'));
const kurals = Array.isArray(raw) ? raw : raw.kurals ?? Object.values(raw);

const tokenize = (value) => {
  if (typeof value !== 'string') return [];
  const trimmed = value.trim();
  return trimmed ? trimmed.split(/\s+/) : [];
};

// Kurals whose source text contains a whitespace break inside a lexical or
// sandhi form, leaving detached fragments among the whitespace tokens.
const SOURCE_FORMATTING = new Set([
  30, 39, 48, 49, 55, 79, 82, 93, 134, 143, 196, 244, 250, 266, 328, 330, 332,
  338, 342, 347, 361, 392, 398, 399, 408, 417, 509, 518, 520, 530, 532, 577,
  591, 607, 656, 659, 670, 690, 791, 796, 821, 834, 895, 908, 950, 952, 956,
  967, 976, 988, 1098, 1105, 1117, 1129, 1130, 1192, 1206, 1259, 1282, 1284,
  1301, 1307
]);

// Natural word / sandhi / compound segmentation whose whitespace token count
// differs from the traditional 4 + 3 சீர் scansion.
const TRADITIONAL_STRUCTURE = new Set([
  31, 34, 42, 60, 65, 66, 70, 74, 97, 205, 211, 311, 319, 334, 346, 450, 466,
  542, 685, 758, 938, 960, 1081, 1237, 1313
]);

const strict = [];
const exceptions = [];
const splitCounts = new Map();

for (const kural of kurals) {
  const tokens1 = tokenize(kural.line1Ta);
  const tokens2 = tokenize(kural.line2Ta);
  const total = tokens1.length + tokens2.length;
  if (total === 7 && tokens1.length > 0 && tokens2.length > 0) {
    strict.push(kural);
    continue;
  }
  const split = `${tokens1.length} + ${tokens2.length} = ${total}`;
  splitCounts.set(split, (splitCounts.get(split) ?? 0) + 1);
  const isFormatting = SOURCE_FORMATTING.has(kural.number);
  const isTraditional = TRADITIONAL_STRUCTURE.has(kural.number);
  if (!isFormatting && !isTraditional) {
    throw new Error(`Unclassified exception Kural ${kural.number}`);
  }
  exceptions.push({
    number: kural.number,
    line1Ta: kural.line1Ta,
    line2Ta: kural.line2Ta,
    tokenSummary: split,
    tokens1: tokens1.length,
    tokens2: tokens2.length,
    total,
    classification: isFormatting
      ? 'Preliminary: source-formatting irregularity (requires Tamil scholarly confirmation)'
      : 'Preliminary: traditional verse structure (requires Tamil scholarly confirmation)',
    treatment: isFormatting
      ? 'Keep both original source lines verbatim; render two lines with shared left alignment and nowrap auto-fit. Do not auto-merge or rewrite in UI code. Requires confirmation by a qualified Tamil scholar before any editorial change; if confirmed, optionally add verified சீர் metadata without changing the source text.'
      : 'Keep both original source lines verbatim; treat whitespace tokens as source word segmentation, not சீர். Render two lines with shared left alignment and nowrap auto-fit; do not force 4 + 3. Requires confirmation by a qualified Tamil scholar before any editorial change; if confirmed, optionally record verified சீர் metadata.'
  });
}

const classifiedNumbers = new Set([
  ...SOURCE_FORMATTING,
  ...TRADITIONAL_STRUCTURE
]);
const exceptionNumbers = new Set(exceptions.map((item) => item.number));
for (const number of classifiedNumbers) {
  if (!exceptionNumbers.has(number)) {
    throw new Error(`Classified Kural ${number} is not a source exception`);
  }
}
if (exceptions.length !== 87) {
  throw new Error(`Expected 87 exceptions, found ${exceptions.length}`);
}
if (SOURCE_FORMATTING.size + TRADITIONAL_STRUCTURE.size !== exceptions.length) {
  throw new Error('Exception classification overlap or gap detected');
}

const lines = [];
lines.push('# Thirukkural source exception report');
lines.push('');
lines.push(
  `Source: \`backend/data/kurals.json\` — ${kurals.length} Kurals audited.`
);
lines.push('');
lines.push('## Summary');
lines.push('');
lines.push(`- Strict seven-whitespace-token Kurals rendered 4 + 3: **${strict.length}**`);
lines.push(`- Source exceptions retained verbatim as their original two lines: **${exceptions.length}**`);
lines.push(
  `- Preliminary source-formatting irregularities (whitespace inside a lexical/sandhi form; requires Tamil scholarly confirmation): **${SOURCE_FORMATTING.size}**`
);
lines.push(
  `- Preliminary traditional verse structures (natural word/sandhi/compound segmentation, not 4 + 3 by whitespace; requires Tamil scholarly confirmation): **${TRADITIONAL_STRUCTURE.size}**`
);
lines.push('');
lines.push(
  '> **Scholarly confirmation required:** The two exception categories below are preliminary manual observations made by inspecting the whitespace in the supplied source text. They are not authoritative Tamil literary or prosodic verdicts. Every exception classification must be confirmed by a qualified Tamil scholar (for example, a Tamil prosody/Thirukkural subject expert) before it is used for any editorial decision, source correction, or சீர் annotation. This report does not modify the source corpus.'
);
lines.push('');
lines.push('Whitespace split breakdown:');
lines.push('');
for (const [split, count] of [...splitCounts.entries()].sort((a, b) => b[1] - a[1])) {
  lines.push(`- ${split}: ${count}`);
}
lines.push('');
lines.push('## Findings');
lines.push('');
lines.push(
  'Whitespace-separated words are not the same unit as traditional Tamil சீர். The audit therefore does not rewrite or silently re-split the source. The 87 non-seven-token Kurals fall into two groups:'
);
lines.push('');
lines.push(
  '1. **Preliminary source-formatting irregularities** appear to have at least one visible whitespace break inside a lexical or sandhi form, producing detached fragments (for example `க்கும்`, `ம்`, `ட`, `யவர்`, `வூர்`, `றல்லார்`). These remain source text verbatim and are rendered as two unbroken, auto-fitted lines with a shared left edge. Whether each break is truly a formatting defect requires confirmation by a qualified Tamil scholar.'
);
lines.push(
  '2. **Preliminary traditional verse structures** appear to use natural words, sandhi or joined compounds whose whitespace count differs from 4 + 3 (for example `3 + 3` or `5 + 3` natural word groupings). Traditional couplet structure should not be inferred from spaces alone, and whether each form is valid traditional usage requires confirmation by a qualified Tamil scholar. The text is not rewritten.'
);
lines.push('');
lines.push('Recommended treatment for both groups (pending Tamil scholarly confirmation):');
lines.push('');
lines.push(
  '- Keep the original two source lines unchanged in the data and in the UI.'
);
lines.push(
  '- Render exactly two displayed lines with both lines starting at the same left horizontal position; never centre each line independently and never wrap unintentionally.'
);
lines.push(
  '- Do not auto-merge, auto-split, add or remove characters to force 4 + 3 words.'
);
lines.push(
  '- Do not change the source based on this report alone: obtain explicit confirmation of each classification from a qualified Tamil scholar.'
);
lines.push(
  '- After scholarly confirmation, optionally store verified சீர் metadata separately from the source text for future scholarly use.'
);
lines.push('');
lines.push('## Full exception list');
lines.push('');
lines.push(
  '| Kural | Token split | Original line 1 | Original line 2 | Finding | Recommended treatment |'
);
lines.push('| ---: | :---: | --- | --- | --- | --- |');
for (const item of exceptions) {
  const escapeCell = (value) => String(value).replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');
  lines.push(
    `| ${item.number} | ${item.tokenSummary} | ${escapeCell(item.line1Ta)} | ${escapeCell(item.line2Ta)} | ${item.classification} | ${item.treatment} |`
  );
}
lines.push('');
lines.push(
  'Rendering rule verified by `frontend/tests/kural-formatting.test.tsx` and `npm run audit:kurals`: original Tamil is unchanged and every exception keeps its exact source lines.'
);
lines.push('');

fs.mkdirSync(path.dirname(outputPath), { recursive: true });
fs.writeFileSync(outputPath, lines.join('\n'), 'utf8');
console.log(`Wrote ${outputPath}`);
console.log(
  `Exceptions: ${exceptions.length} (source-formatting: ${SOURCE_FORMATTING.size}, valid traditional structure: ${TRADITIONAL_STRUCTURE.size})`
);
