import { ContentStatus } from '#prisma';
import { db, dataFile, readJson, validateNumbers, validateCatalog, validateTamil, getChapterForKural, run } from '../src/content/import-support.js';

type Row = {number: number; chapterId: number; chapterTa: string; sectionId: number; sectionTa: string; line1Ta: string; line2Ta: string};
await run(async () => {
  await validateCatalog();
  const rows = await readJson<Row[]>(dataFile('kurals.json'));
  const upstream = await readJson<Array<{id: number; kural: string}>>(dataFile('source-kurals-api.json'));
  const chapterNames = await readJson<Array<{athikaaram: string}>>(dataFile('source-chapters.json'));
  const sectionNames = await readJson<Array<{paal: string}>>(dataFile('source-sections.json'));
  validateNumbers(rows, true);
  for (const row of rows) {
    const chapter = getChapterForKural(row.number);
    if (row.chapterId !== chapter.number || row.sectionId !== chapter.sectionId) throw new Error('Invalid mapping: ' + row.number);
    const original = upstream[row.number - 1];
    if (original?.id !== row.number || original.kural !== row.line1Ta + '$' + row.line2Ta ||
        chapterNames[row.chapterId - 1]?.athikaaram !== row.chapterTa ||
        sectionNames[row.sectionId - 1]?.paal !== row.sectionTa) throw new Error('Source mismatch: ' + row.number);
    validateTamil(row.line1Ta); validateTamil(row.line2Ta);
  }
  let imported = 0;
  await db.$transaction(async tx => {
    const existing = await tx.kural.findMany({orderBy: {number: 'asc'}});
    if (existing.length !== 1330) throw new Error('Run the structural seed first');
    for (const [i, record] of existing.entries()) {
      const row = rows.find(r => r.number === record.number)!;
      if (!row || record.id !== row.number || record.chapterId !== row.chapterId || record.sectionId !== row.sectionId)
        throw new Error('Database mapping mismatch at ' + i);
      if ((record.line1Ta || record.line2Ta || record.rightsVerified) &&
          (record.line1Ta !== row.line1Ta || record.line2Ta !== row.line2Ta))
        throw new Error('Existing content differs at Kural ' + row.number);
    }
    for (const record of existing) {
      const row = rows.find(r => r.number === record.number)!;
      if (record.line1Ta && record.line2Ta) continue;
      await tx.kural.update({where: {id: record.id}, data: {
        line1Ta: row.line1Ta, line2Ta: row.line2Ta, contentStatus: ContentStatus.PARTIAL,
        sourceUrl: 'https://thirukkural.senkanthal.org/kural/' + row.number,
        sourceName: 'Senkanthal Thirukkural API', licenseName: 'MIT',
        attributionText: 'Thiruvalluvar, Thirukkural; Senkanthal Thirukkural API (MIT).',
        rightsVerified: true, importedAt: new Date()
      }});
      imported++;
    }
  }, {timeout: 600000});
  console.log({imported, verified: await db.kural.count({where: {rightsVerified: true, line1Ta: {not: null}, line2Ta: {not: null}}})});
});
