/*
 * Read-only audit of every source Thirukkural in backend/data/kurals.json
 * against the strict 4 + 3 whitespace-token couplet rule.
 *
 * The audit never writes to or rewrites the source corpus or any other file.
 * It prints:
 *  - total / strict / fallback counts
 *  - the breakdown of non-conforming source word splits
 *  - every non-conforming Kural number with its original lines
 *
 * Exception classifications are provisional and require confirmation by a
 * qualified Tamil scholar; see docs/kural-source-exceptions.md.
 *
 * Exits non-zero if the corpus fails basic integrity checks (count, unique
 * sequential numbering, non-empty lines, or reconciliation of totals).
 *
 * Usage: node scripts/audit-kurals.cjs [--json]
 */
const fs = require('node:fs');
const path = require('node:path');

const dataPath = path.resolve(__dirname, '../../backend/data/kurals.json');
const raw = JSON.parse(fs.readFileSync(dataPath, 'utf8'));
const kurals = Array.isArray(raw) ? raw : raw.kurals ?? Object.values(raw);

const tokenize = (value) => {
  if (typeof value !== 'string') return [];
  const trimmed = value.trim();
  return trimmed ? trimmed.split(/\s+/) : [];
};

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
  const split = `${tokens1.length}+${tokens2.length} (${total} words)`;
  splitCounts.set(split, (splitCounts.get(split) ?? 0) + 1);
  exceptions.push({
    number: kural.number,
    line1Ta: kural.line1Ta,
    line2Ta: kural.line2Ta,
    line1Words: tokens1.length,
    line2Words: tokens2.length,
    totalWords: total
  });
}

const problems = [];
if (kurals.length !== 1330) {
  problems.push(`Unexpected Kural count: ${kurals.length} (expected 1330)`);
}
if (strict.length + exceptions.length !== kurals.length) {
  problems.push(
    `Strict (${strict.length}) + exceptions (${exceptions.length}) does not equal total (${kurals.length})`
  );
}
const seenNumbers = new Set();
for (const kural of kurals) {
  if (!Number.isInteger(kural.number) || kural.number < 1 || kural.number > 1330) {
    problems.push(`Invalid Kural number: ${JSON.stringify(kural.number)}`);
  }
  if (seenNumbers.has(kural.number)) {
    problems.push(`Duplicate Kural number: ${kural.number}`);
  }
  seenNumbers.add(kural.number);
  if (typeof kural.line1Ta !== 'string' || !kural.line1Ta.trim()) {
    problems.push(`Kural ${kural.number} has an empty or missing line1Ta`);
  }
  if (typeof kural.line2Ta !== 'string' || !kural.line2Ta.trim()) {
    problems.push(`Kural ${kural.number} has an empty or missing line2Ta`);
  }
  if (
    typeof kural.line1Ta === 'string' &&
    typeof kural.line2Ta === 'string' &&
    (kural.line1Ta !== kural.line1Ta.trim() || kural.line2Ta !== kural.line2Ta.trim())
  ) {
    problems.push(`Kural ${kural.number} has leading/trailing whitespace in its source lines`);
  }
}
if (kurals.length === 1330) {
  for (let n = 1; n <= 1330; n++) {
    if (!seenNumbers.has(n)) problems.push(`Missing Kural number: ${n}`);
  }
}

const report = {
  source: 'backend/data/kurals.json',
  readOnly: true,
  total: kurals.length,
  strict: strict.length,
  exceptions: exceptions.length,
  splitBreakdown: [...splitCounts.entries()].map(([split, count]) => ({ split, count })),
  exceptionNumbers: exceptions.map((item) => item.number),
  exceptionDetails: exceptions,
  exceptionClassificationNote:
    'Exception classifications are provisional manual observations and require confirmation by a qualified Tamil scholar; see docs/kural-source-exceptions.md.',
  ok: problems.length === 0,
  problems
};

if (process.argv.includes('--json')) {
  console.log(JSON.stringify(report, null, 2));
} else {
  console.log(`Thirukkural source audit (${report.total} Kurals, read-only)`);
  console.log(`Strict 7-word (rendered 4 + 3): ${report.strict}`);
  console.log(`Source exceptions (rendered faithfully as supplied): ${report.exceptions}`);
  for (const item of report.splitBreakdown) {
    console.log(`  ${item.split}: ${item.count}`);
  }
  console.log('Exception Kural numbers:');
  console.log(report.exceptionNumbers.join(', '));
  console.log(
    'Note: exception classifications are provisional and require confirmation by a Tamil scholar (docs/kural-source-exceptions.md).'
  );
}

if (problems.length > 0) {
  for (const problem of problems) console.error(`AUDIT FAILURE: ${problem}`);
  process.exitCode = 1;
} else if (!process.argv.includes('--json')) {
  console.log('Integrity checks passed: source corpus is intact and totals reconcile.');
}
