import { ContentStatus, ExplanationAuthor } from '#prisma';
import { db, dataFile, readJson, validateNumbers, validateTamil, run } from '../src/content/import-support.js';
import { AUTHOR_LABELS } from '../src/content/catalog.js';

type Row = {number: number; textTa: string; sourceUrl: string};
await run(async () => {
  const rows = await readJson<Row[]>(dataFile('parimelazhagar.json'));
  validateNumbers(rows, false);
  for (const row of rows) {
    validateTamil(row.textTa);
    if (!row.sourceUrl.startsWith('https://ta.wikisource.org/wiki/')) throw new Error('Invalid source URL');
  }
  let imported = 0;
  await db.$transaction(async tx => {
    const existing = await tx.explanation.findMany({where: {author: ExplanationAuthor.PARIMELAZHAGAR}});
    if (existing.length !== 1330) throw new Error('Run the structural seed first');
    const byNumber = new Map(existing.map(e => [e.kuralId, e]));
    for (const row of rows) {
      const old = byNumber.get(row.number);
      if (!old || (old.textTa && old.textTa !== row.textTa) || (old.rightsVerified && old.textTa !== row.textTa))
        throw new Error('Existing content differs at Kural ' + row.number);
    }
    const meta = AUTHOR_LABELS.PARIMELAZHAGAR;
    for (const row of rows) {
      const old = byNumber.get(row.number)!;
      if (old.rightsVerified && old.textTa === row.textTa) continue;
      await tx.explanation.update({where: {id: old.id}, data: {
        textTa: row.textTa, status: ContentStatus.VERIFIED, sourceName: meta.sourceName,
        sourceUrl: row.sourceUrl, licenseName: meta.licenseName, licenseUrl: meta.licenseUrl,
        attributionText: 'Parimelazhagar, திருக்குறள் பரிமேலழகர் உரை; Tamil Wikisource contributors, CC BY-SA 4.0. Extracted from the source page.',
        shareAlikeRequired: true, rightsVerified: true, importedAt: new Date()
      }});
      imported++;
    }
  }, {timeout: 600000});
  console.log({imported, verified: await db.explanation.count({where: {author: 'PARIMELAZHAGAR', rightsVerified: true}})});
});
