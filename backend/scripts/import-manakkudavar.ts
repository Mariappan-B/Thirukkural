import { ContentStatus } from '#prisma';
import { readFile } from 'node:fs/promises';
import { basename } from 'node:path';
import { db, readJson, validateNumbers, validateTamil, run } from '../src/content/import-support.js';

// Permission must cover online distribution and retention of the original header.
await run(async () => {
  const args = process.argv.slice(2);
  const value = (flag: string) => args[args.indexOf(flag) + 1];
  if (!args.includes('--authorised') || !args.includes('--permission') || !args.includes('--data') || !args.includes('--header'))
    throw new Error('Requires --authorised --permission <document.json> --data <records.json> --header <original-header-file>');
  const permission = await readJson<{grantedBy: string; reference: string; scope: string; date: string}>(value('--permission'));
  if (![permission.grantedBy, permission.reference, permission.scope, permission.date].every(v => typeof v === 'string' && v.trim()))
    throw new Error('Documented permission details are required');
  const header = await readFile(value('--header'));
  if (!header.length) throw new Error('Original header is required');
  const rows = await readJson<Array<{number: number; textTa: string}>>(value('--data'));
  validateNumbers(rows, true);
  rows.forEach(r => validateTamil(r.textTa));
  let imported = 0;
  await db.$transaction(async tx => {
    const existing = await tx.explanation.findMany({where: {author: 'MANAKKUDAVAR'}});
    const byNumber = new Map(existing.map(e => [e.kuralId, e]));
    for (const row of rows) {
      const old = byNumber.get(row.number);
      if (!old || (old.textTa && old.textTa !== row.textTa)) throw new Error('Existing content differs: ' + row.number);
    }
    for (const row of rows) {
      const old = byNumber.get(row.number)!;
      if (old.rightsVerified && old.textTa === row.textTa) continue;
      await tx.explanation.update({where: {id: old.id}, data: {
        textTa: row.textTa, status: ContentStatus.VERIFIED, rightsVerified: true,
        headerRetained: true, sourceName: 'Project Madurai',
        sourceUrl: 'https://www.projectmadurai.org/pm_etexts/pdf/pm0650.pdf',
        licenseName: 'Project Madurai permission',
        attributionText: 'Manakkudavar, Project Madurai pm0650.pdf. Original header retained in the import log.',
        licenseNote: JSON.stringify(permission), importedAt: new Date()
      }});
      imported++;
    }
    if (imported) await tx.contentImportLog.create({data: {
      sourceDescription: 'Project Madurai pm0650.pdf', rightsAttestation: JSON.stringify(permission),
      importedBy: permission.grantedBy, mode: 'AUTHORISED_MANAKKUDAVAR',
      explanationsImported: imported, validationPassed: true,
      reportJson: {originalHeader: {name: basename(value('--header')), base64: header.toString('base64')}}
    }});
  }, {timeout: 600000});
  console.log({imported});
});
