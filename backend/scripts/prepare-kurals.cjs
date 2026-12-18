// Run with the three unmodified Senkanthal API responses saved in data/.
const fs = require('node:fs');
const path = require('node:path');
const dir = path.join(__dirname, '../data');
const read = name => JSON.parse(fs.readFileSync(path.join(dir, name), 'utf8'));
const kurals = read('source-kurals-api.json'), chapters = read('source-chapters.json'), sections = read('source-sections.json');
if (kurals.length !== 1330 || chapters.length !== 133 || sections.length !== 3) throw Error('Unexpected source counts');
const result = kurals.map(({id, kural}, index) => {
  const lines = kural.split('$');
  if (id !== index + 1 || lines.length !== 2 || lines.some(s => !/[\u0b80-\u0bff]/.test(s))) throw Error('Invalid Kural ' + id);
  const chapter = chapters[Math.floor(index / 10)];
  const sectionId = id <= 380 ? 1 : id <= 1080 ? 2 : 3;
  if (chapter.id !== Math.floor(index / 10) + 1) throw Error('Invalid chapter');
  return {number: id, chapterId: chapter.id, chapterTa: chapter.athikaaram,
    sectionId, sectionTa: sections[sectionId - 1].paal, line1Ta: lines[0], line2Ta: lines[1]};
});
fs.writeFileSync(path.join(dir, 'kurals.json'), JSON.stringify(result, null, 2) + '\n');
