const fs = require('node:fs');
const decode = s => s.replace(/&apos;/g, "'").replace(/&ldquo;/g, '“').replace(/&rdquo;/g, '”').replace(/&amp;/g, '&');
const englishAliases = {
  'குறள்': 'Kural', 'அதிகாரம்': 'Chapter', 'திருக்குறள்': 'Thirukkural',
  'திருக்குறள் · ஓலைச்சுவடி': 'Thirukkural · Oolaichuvadi',
  'இன்றைய குறள்': "Today's Kural", 'திருக்குறள் நூலகம்': 'Thirukkural Library',
  'வாசிப்பு வரலாறு · History': 'Reading History',
  'சுயவிவரம் · Profile': 'Profile', 'சேர்ந்து படிப்போம் · Together': 'Read Together',
  'வாசிப்புத் தொடர்ச்சி · Streak': 'Reading Streak',
  'All 133 Chapters · அனைத்து அதிகாரங்கள்': 'All 133 Chapters',
  'Manuscript Index · 133 அதிகாரங்கள்': 'Manuscript Index · 133 Chapters',
  'Pending Readings · விடுபட்ட குறள்கள்': 'Pending Readings',
  'Mark as Read · படித்துவிட்டேன்': 'Mark as Read',
  'Commentaries: பரிமேலழகர் உரை · மணக்குடவர் உரை': 'Commentaries · Parimelazhagar · Manakkudavar',
  'இந்த உரை விரைவில் கிடைக்கும்': 'This commentary will be available soon',
  'இந்தக் குறள் விரைவில் கிடைக்கும்': 'This Kural will be available soon'
};
const messages = {};
for (const line of fs.readFileSync('src/i18n/messages.tsv', 'utf8').trim().split(/\r?\n/)) {
  const [key, ta, tl, extra] = line.split('|');
  if (!key || !ta || !tl || extra || Object.hasOwn(messages, decode(key))) throw Error('Invalid or duplicate message: ' + key);
  messages[decode(key)] = [ta, englishAliases[key] ?? decode(key), tl];
}
fs.writeFileSync('src/i18n/messages.ts', '// Generated from messages.tsv. Run npm run i18n:generate.\nexport const messages = ' + JSON.stringify(messages, null, 2) + ' as const;\n');
