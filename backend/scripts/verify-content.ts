import {db, dataFile, readJson, validateCatalog, run} from '../src/content/import-support.js';
import {CHAPTERS, SECTIONS, getChapterForKural} from '../src/content/catalog.js';

await run(async () => {
  await validateCatalog();
  const [source, commentary, sections, chapters, kurals] = await Promise.all([
    readJson<Array<{number: number; line1Ta: string; line2Ta: string}>>(dataFile('kurals.json')),
    readJson<Array<{number: number; textTa: string; sourceUrl: string}>>(dataFile('parimelazhagar.json')),
    db.section.findMany(), db.chapter.findMany(),
    db.kural.findMany({include: {explanations: true}, orderBy: {number: 'asc'}})
  ]);
  const verses = new Map(source.map(v => [v.number, v]));
  const urai = new Map(commentary.map(v => [v.number, v]));
  const invalid: string[] = [];
  const missingKurals: number[] = [];
  const missingParimelazhagar: number[] = [];
  let originalKurals = 0, parimelazhagar = 0, pendingManakkudavar = 0;
  if (sections.length !== 3 || chapters.length !== 133) invalid.push('Catalog counts');
  for (const c of chapters) {
    const expected = CHAPTERS.find(x => x.number === c.number);
    if (!expected || c.nameTa !== expected.nameTa || c.sectionId !== expected.sectionId ||
        c.startKural !== expected.startKural || c.endKural !== expected.endKural) invalid.push('Chapter ' + c.number);
  }
  for (const s of sections) if (SECTIONS.find(x => x.id === s.id)?.nameTa !== s.nameTa) invalid.push('Section ' + s.id);
  const byNumber = new Map(kurals.map(k => [k.number, k]));
  if (byNumber.size !== kurals.length) invalid.push('Duplicate Kural numbers');
  for (let n = 1; n <= 1330; n++) {
    const k = byNumber.get(n), v = verses.get(n), p = urai.get(n), c = getChapterForKural(n);
    if (!k) { missingKurals.push(n); missingParimelazhagar.push(n); continue; }
    if (k.chapterId !== c.number || k.sectionId !== c.sectionId) invalid.push('Mapping ' + n);
    if (v && k.rightsVerified && k.line1Ta === v.line1Ta && k.line2Ta === v.line2Ta && k.importedAt && k.sourceName && k.licenseName && k.attributionText) originalKurals++;
    else missingKurals.push(n);
    const exp = k.explanations.find(e => e.author === 'PARIMELAZHAGAR');
    if (p && exp?.rightsVerified && exp.status === 'VERIFIED' && exp.textTa === p.textTa &&
        exp.sourceUrl === p.sourceUrl && exp.shareAlikeRequired && exp.licenseName === 'CC BY-SA 4.0') parimelazhagar++;
    else missingParimelazhagar.push(n);
    const m = k.explanations.find(e => e.author === 'MANAKKUDAVAR');
    if (m && !m.textTa && !m.rightsVerified && m.status === 'AWAITING_AUTHORISED_IMPORT') pendingManakkudavar++;
  }
  const report = {sections: sections.length, chapters: chapters.length, kurals: kurals.length, originalKurals,
    parimelazhagar, pendingManakkudavar, missingKurals, missingParimelazhagar, invalid};
  console.log(JSON.stringify(report, null, 2));
  if (invalid.length || missingKurals.length || missingParimelazhagar.length || pendingManakkudavar !== 1330) process.exitCode = 1;
});
