/**
 * Static notification copy in the three supported interface languages.
 *
 * Notification rows store dictionary keys (titleKey / bodyKey) rather than translated
 * text, so the notification centre can render them through the frontend i18n
 * dictionary. Web Push payloads are localized on the backend using this catalogue,
 * which carries the exact same keys and three translations. No runtime machine
 * translation is ever performed, and Kural/commentary text is never included here.
 */

export const NOTIFICATION_TITLES = {
  dailyReminder: "Today's Kural is waiting",
  incompleteReminder: "Today's reading is still pending",
  streakAtRisk: 'Your reading streak is at risk',
  readingCompleted: 'Reading recorded',
  milestone: 'Milestone reached',
  chapterCompleted: 'Chapter completed',
  sectionCompleted: 'Section completed',
  streakMilestone: 'Streak milestone',
  journeyMilestone: 'Journey milestone',
  circleInvitation: 'New private circle invitation',
  groupProgress: 'Circle reading update'
} as const;

export const NOTIFICATION_BODIES = {
  dailyReminder: "A new day, a new Kural. Take a quiet moment for today's Thirukkural.",
  incompleteReminder:
    "You haven't completed today's Kural yet. Take a moment to continue your reading journey!",
  streakAtRisk: "Keep your {streak}-day streak alive — today's Kural is still waiting for you.",
  readingCompleted: "Today's Kural is complete. Your consistency is growing steadily.",
  chapterCompleted:
    'You have completed Chapter {chapter} · {chapterName}. Continue your journey whenever you are ready.',
  sectionCompleted:
    'You have completed {sectionName}. A beautiful milestone on your Thirukkural journey.',
  streakMilestone:
    'You have kept your reading streak for {days} days. Consistency is its own reward.',
  journeyMilestone: 'You have completed {percent}% of your Thirukkural reading journey.',
  circleInvitation:
    'You have been invited to join the private reading circle "{circleName}". Ask the circle owner for the invitation code.',
  groupProgress:
    'Everyone in "{circleName}" has completed today\'s shared Kural. Read together, grow together!'
} as const;

export type NotificationLanguage = 'ta' | 'en' | 'tl';

/** Every dictionary key used by notifications. Kept in sync with frontend messages.tsv. */
export const NOTIFICATION_DICTIONARY_KEYS: string[] = [
  ...Object.values(NOTIFICATION_TITLES),
  ...Object.values(NOTIFICATION_BODIES)
];

interface NotificationEntry {
  ta: string;
  en: string;
  tl: string;
}

export const NOTIFICATION_TRANSLATIONS: Record<string, NotificationEntry> = {
  "Today's Kural is waiting": {
    ta: 'இன்றைய திருக்குறள் உங்களுக்காகக் காத்திருக்கிறது',
    en: "Today's Kural is waiting",
    tl: 'Indraiya Thirukkural ungalukkaga kaathirukkiradhu'
  },
  "A new day, a new Kural. Take a quiet moment for today's Thirukkural.": {
    ta: 'புதிய நாள், புதிய குறள். இன்றைய திருக்குறளுக்கு ஒரு அமைதியான நேரம் ஒதுக்குங்கள்.',
    en: "A new day, a new Kural. Take a quiet moment for today's Thirukkural.",
    tl: 'Pudhiya naal, pudhiya Kural. Indraiya Thirukkuralukku oru amaidhiyaana neram odhungungal.'
  },
  "Today's reading is still pending": {
    ta: 'இன்றைய வாசிப்பு இன்னும் நிலுவையில் உள்ளது',
    en: "Today's reading is still pending",
    tl: 'Indraiya vaasippu innum nilaiyil ulladhu'
  },
  "You haven't completed today's Kural yet. Take a moment to continue your reading journey!": {
    ta: 'இன்றைய திருக்குறளை இன்னும் படிக்கவில்லை. உங்கள் வாசிப்புப் பயணத்தைத் தொடருங்கள்!',
    en: "You haven't completed today's Kural yet. Take a moment to continue your reading journey!",
    tl: 'Innaiku Kural innum padikkala! Ungal vaasippu payanathai thodarunga!'
  },
  'Your reading streak is at risk': {
    ta: 'உங்கள் வாசிப்புத் தொடர்ச்சி ஆபத்தில் உள்ளது',
    en: 'Your reading streak is at risk',
    tl: 'Ungal vaasippu thodarchi aabathil ulladhu'
  },
  "Keep your {streak}-day streak alive — today's Kural is still waiting for you.": {
    ta: 'உங்கள் {streak} நாள் வாசிப்புத் தொடர்ச்சியைத் தொடர இன்றைய குறள் காத்திருக்கிறது.',
    en: "Keep your {streak}-day streak alive — today's Kural is still waiting for you.",
    tl: 'Ungal {streak} naal vaasippu thodarchiyai thodara indraiya Kural kaathirukkiradhu.'
  },
  'Reading recorded': {
    ta: 'வாசிப்பு பதிவானது',
    en: 'Reading recorded',
    tl: 'Vaasippu padhivaanadhu'
  },
  "Today's Kural is complete. Your consistency is growing steadily.": {
    ta: 'இன்றைய குறள் நிறைவடைந்தது. உங்கள் வாசிப்புத் தொடர்ச்சி தொடர்ந்து வளர்கிறது.',
    en: "Today's Kural is complete. Your consistency is growing steadily.",
    tl: 'Indraiya Kural niraivadaindhadhu. Ungal vaasippu thodarchi thodarndhu valargiradhu.'
  },
  'Milestone reached': {
    ta: 'மைல்கல்லை எட்டியுள்ளீர்கள்',
    en: 'Milestone reached',
    tl: 'Milestone reached'
  },
  'Chapter completed': {
    ta: 'அதிகாரம் நிறைவுற்றது',
    en: 'Chapter completed',
    tl: 'Adhigaaram niraivutrathu'
  },
  'You have completed Chapter {chapter} · {chapterName}. Continue your journey whenever you are ready.': {
    ta: 'அதிகாரம் {chapter} · {chapterName} முழுவதும் படித்து முடித்துள்ளீர்கள். தயாராகும்போது பயணத்தைத் தொடருங்கள்.',
    en: 'You have completed Chapter {chapter} · {chapterName}. Continue your journey whenever you are ready.',
    tl: 'Adhigaaram {chapter} · {chapterName} muzhuvadhuma padithu mudithulleergal. Thayaaraagumbodhu payanathai thodarungal.'
  },
  'Section completed': {
    ta: 'பால் நிறைவுற்றது',
    en: 'Section completed',
    tl: 'Paal niraivutrathu'
  },
  'You have completed {sectionName}. A beautiful milestone on your Thirukkural journey.': {
    ta: '{sectionName} முழுவதும் படித்து முடித்துள்ளீர்கள். இது உங்கள் திருக்குறள் பயணத்தின் அழகான மைல்கல்.',
    en: 'You have completed {sectionName}. A beautiful milestone on your Thirukkural journey.',
    tl: '{sectionName} muzhuvadhuma padithu mudithulleergal. Idhu ungal Thirukkural payanathin azhagana milestone.'
  },
  'Streak milestone': {
    ta: 'தொடர்ச்சி மைல்கல்',
    en: 'Streak milestone',
    tl: 'Thodarchi milestone'
  },
  'You have kept your reading streak for {days} days. Consistency is its own reward.': {
    ta: '{days} நாட்கள் தொடர்ந்து வாசித்துள்ளீர்கள். நிலைத்த வாசிப்பே சிறந்த பரிசு.',
    en: 'You have kept your reading streak for {days} days. Consistency is its own reward.',
    tl: '{days} naalgal thodarndhu vaasithulleergal. Nilaiththa vaasippae sirandha parisu.'
  },
  'Journey milestone': {
    ta: 'வாசிப்புப் பயண மைல்கல்',
    en: 'Journey milestone',
    tl: 'Vaasippu payana milestone'
  },
  'You have completed {percent}% of your Thirukkural reading journey.': {
    ta: 'உங்கள் திருக்குறள் வாசிப்புப் பயணத்தில் {percent}% நிறைவடைந்துள்ளது.',
    en: 'You have completed {percent}% of your Thirukkural reading journey.',
    tl: 'Ungal Thirukkural vaasippu payanathil {percent}% niraivadaindhuLLadhu.'
  },
  'New private circle invitation': {
    ta: 'புதிய தனிப்பட்ட வட்ட அழைப்பு',
    en: 'New private circle invitation',
    tl: 'Pudhiya thanippatta circle invitation'
  },
  'You have been invited to join the private reading circle "{circleName}". Ask the circle owner for the invitation code.': {
    ta: '"{circleName}" என்ற தனிப்பட்ட வாசிப்பு வட்டத்தில் இணைய உங்களுக்கு அழைப்பு வந்துள்ளது. அழைப்புக் குறியீட்டை வட்ட உரிமையாளரிடம் கேளுங்கள்.',
    en: 'You have been invited to join the private reading circle "{circleName}". Ask the circle owner for the invitation code.',
    tl: '"{circleName}" private reading circle-il inaiya ungalukku invitation vandhulladhu. Invite code-ai circle owner-idam kelungal.'
  },
  'Circle reading update': {
    ta: 'வட்ட வாசிப்புப் புதுப்பிப்பு',
    en: 'Circle reading update',
    tl: 'Circle vaasippu update'
  },
  'Everyone in "{circleName}" has completed today\'s shared Kural. Read together, grow together!': {
    ta: '"{circleName}" வட்டத்தில் உள்ள அனைவரும் இன்றைய பகிரப்பட்ட குறளைப் படித்து முடித்துள்ளனர். சேர்ந்து படிப்போம், ஒன்றாக வளர்வோம்!',
    en: 'Everyone in "{circleName}" has completed today\'s shared Kural. Read together, grow together!',
    tl: '"{circleName}" circle-il ulla anaivarum indraiya shared Kuralai padithu mudithullanar. Serndhu padippom, ondraaga valarvom!'
  }
};

export function renderNotificationCopy(
  language: NotificationLanguage,
  titleKey: string,
  bodyKey: string,
  params?: Record<string, string | number> | null
): { title: string; body: string } {
  const render = (key: string) => {
    const entry = NOTIFICATION_TRANSLATIONS[key];
    const template = entry ? entry[language] ?? entry.en : key;
    return template.replace(/\{(\w+)\}/g, (match, name: string) =>
      params && params[name] !== undefined ? String(params[name]) : match
    );
  };
  return { title: render(titleKey), body: render(bodyKey) };
}
