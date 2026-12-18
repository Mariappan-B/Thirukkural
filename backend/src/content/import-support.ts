import 'dotenv/config';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { PrismaClient } from '#prisma';
import { CHAPTERS, SECTIONS, TOTAL_KURALS, getChapterForKural } from './catalog.js';

export const db = new PrismaClient();
export const dataFile = (name: string) => resolve(process.cwd(), 'data', name);
export async function readJson<T>(file: string): Promise<T> {
  return JSON.parse(await readFile(file, 'utf8')) as T;
}
export function validateNumbers(rows: {number: number}[], requireFull: boolean) {
  const seen = new Set<number>();
  for (const row of rows) {
    if (!Number.isInteger(row.number) || row.number < 1 || row.number > TOTAL_KURALS)
      throw new Error('Invalid Kural number: ' + row.number);
    if (seen.has(row.number)) throw new Error('Duplicate Kural number: ' + row.number);
    seen.add(row.number);
  }
  const missing = Array.from({length: TOTAL_KURALS}, (_, i) => i + 1).filter(n => !seen.has(n));
  console.log(JSON.stringify({records: rows.length, duplicates: 0, missing}));
  if (requireFull && missing.length) throw new Error('Incomplete dataset');
}
export async function validateCatalog() {
  const chapters = await readJson<Array<{id: number; athikaaram: string}>>(dataFile('source-chapters.json'));
  const sections = await readJson<Array<{id: number; paal: string}>>(dataFile('source-sections.json'));
  const aliases: Record<number, string> = {
    7: 'புதல்வரைப் பெறுதல்', 26: 'புலான்மறுத்தல்', 28: 'கூடாவொழுக்கம்',
    46: 'சிற்றினஞ்சேராமை', 63: 'இடுக்கணழியாமை', 88: 'பகைத்திறந்தெரிதல்',
    112: 'நலம்புனைந்துரைத்தல்'
  };
  const norm = (s: string) => s.replace(/\s/g, '');
  if (chapters.length !== 133 || sections.length !== 3 || CHAPTERS.length !== 133) throw new Error('Invalid catalog counts');
  for (const c of CHAPTERS) {
    const source = chapters[c.number - 1];
    if (!source || source.id !== c.number || ![c.nameTa, aliases[c.number]].some(v => v && norm(v) === norm(source.athikaaram)))
      throw new Error('Chapter name mismatch: ' + c.number);
  }
  for (const s of SECTIONS) if (sections[s.id - 1]?.paal !== s.nameTa) throw new Error('Section mismatch: ' + s.id);
}
export function validateTamil(text: string) {
  if (typeof text !== 'string' || !/[\u0b80-\u0bff]/.test(text)) throw new Error('Missing Tamil text');
}
export async function run(task: () => Promise<void>) {
  try { await task(); } catch (error) { console.error(error); process.exitCode = 1; }
  finally { await db.$disconnect(); }
}
export { getChapterForKural };
