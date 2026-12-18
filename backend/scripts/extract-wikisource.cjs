// Extract the explicitly identified meaning from saved Tamil Wikisource pages.
// Usage from repository root: node backend/scripts/extract-wikisource.cjs <pages-dir> <urls-json>
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('../../frontend/node_modules/jsdom');
const urls = JSON.parse(fs.readFileSync(process.argv[3], 'utf8'));
const output = [];
const issues = [];
const heading = /^(?:திருக்குறள்|குறள்)\s*[:：]?\s*(\d+)/;
for (let chapter = 1; chapter <= 133; chapter++) {
  const dom = new JSDOM(fs.readFileSync(path.join(process.argv[2], chapter + '.html'), 'utf8'));
  const root = dom.window.document.querySelector('.mw-parser-output');
  const blocks = [...root.querySelectorAll('h1,h2,h3,h4,h5,h6,p,dl')].filter(x =>
    !x.closest('.ws-noexport, .references, .reflist, script, style') &&
    !x.parentElement.closest('p,dl'));
  let groups = [];
  const preamble = [];
  for (const block of blocks) {
    const text = block.textContent.trim().replace(/\s+/g, ' ');
    const match = /^H[1-6]$/.test(block.tagName) && text.match(heading);
    if (match) groups.push({number: Number(match[1]), blocks: []});
    else if (groups.length && text) groups.at(-1).blocks.push(text);
    else if (text) preamble.push(text);
  }
  // Chapter 14's first verse has no heading on Wikisource.
  if (chapter === 14 && groups.length === 9 && groups[0].number === 132) {
    const start = preamble.findIndex(x => /^பரிமேலழகர் உரை\s*\(இதன்/.test(x));
    if (start >= 0) groups.unshift({number: 131, blocks: preamble.slice(start)});
  }
  if (groups.length !== 10) issues.push({chapter, headingCount: groups.length});
  for (let i = 0; i < groups.length; i++) {
    const group = groups[i];
    const expected = (chapter - 1) * 10 + i + 1;
    if (group.number !== expected) issues.push({chapter, expected, heading: group.number});
    // The chapter position determines the number only when the chapter has ten headings.
    if (groups.length !== 10) continue;
    let started = false;
    const parts = [];
    for (let text of group.blocks) {
      // These two pages place the word-by-word gloss under a different label.
      if (expected === 304 && !started && /^உரை\s*விளக்கம்\s*:/.test(text) && text.includes('=')) {
        parts.push(text.replace(/^உரை\s*விளக்கம்\s*:\s*/, ''));
        break;
      }
      if (expected === 456 && !started && text.includes('இதன்பொருள்:')) {
        parts.push(text.slice(text.indexOf('இதன்பொருள்:') + 'இதன்பொருள்:'.length).trim());
        break;
      }
      if (started && /^(?:பரிமேலழகர்\s*உரை\s*விளக்கம்|உரை\s*விளக்கம்|விளக்கம்)/.test(text)) break;
      if (!started) {
        const marker = text.match(/^(?:(?:திருக்குறள்\s*)?பரிமேலழ[^\s(：:]*\s*உரை\s*)?(?:\(?இதன்\s*பொருள்\)?|இதன்பொருள்)?\s*[:：.]?\s*/);
        const explicit = /^(?:(?:திருக்குறள்\s*)?பரிமேலழ[^\s(：:]*\s*உரை|\(?இதன்\s*பொருள்)/.test(text);
        if (!explicit) continue;
        started = true;
        text = text.slice(marker[0].length).replace(/^\(?இதன்\s*பொருள்\)?\s*[:：]?\s*/, '');
      }
      if (text && !/^\d+\.|^[†♥]/.test(text)) parts.push(text);
    }
    if (!parts.length) issues.push({chapter, number: expected, missing: true});
    else output.push({number: expected, textTa: parts.join('\n'), sourceUrl: urls[chapter - 1]});
  }
  dom.window.close();
}
fs.writeFileSync(path.join(__dirname, '../data/parimelazhagar.json'), JSON.stringify(output, null, 2) + '\n');
console.log(JSON.stringify({records: output.length, issues}, null, 2));
