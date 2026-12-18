import type { SectionCode } from '#prisma';

export const REFERENCE_BASE_URL = 'https://www.ytamizh.com/thirukural';

export function buildKuralSourceUrl(kuralNumber: number): string {
  return `${REFERENCE_BASE_URL}/kural-${kuralNumber}/`;
}

export const AUTHORISED_AUTHORS = ['PARIMELAZHAGAR', 'MANAKKUDAVAR'] as const;
export type AuthorisedAuthor = (typeof AUTHORISED_AUTHORS)[number];

export interface AuthorMetadata {
  ta: string;
  en: string;
  sourceName: string;
  sourceUrl: string;
  licenseName: string;
  licenseUrl: string;
  attributionText: string;
  shareAlikeRequired: boolean;
  requiresHeaderRetention: boolean;
  defaultLicenseNote: string;
}

export const AUTHOR_LABELS: Record<AuthorisedAuthor, AuthorMetadata> = {
  PARIMELAZHAGAR: {
    ta: 'பரிமேலழகர் உரை',
    en: 'Parimelazhagar Urai',
    sourceName: 'Tamil Wikisource',
    sourceUrl: 'https://ta.wikisource.org/wiki/திருக்குறள்_பரிமேலழகர்_உரை',
    licenseName: 'CC BY-SA 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
    attributionText:
      'Tamil Wikisource — திருக்குறள் பரிமேலழகர் உரை (CC BY-SA 4.0). Attribution and share-alike terms apply.',
    shareAlikeRequired: true,
    requiresHeaderRetention: false,
    defaultLicenseNote:
      'Awaiting verified import from Tamil Wikisource under CC BY-SA 4.0. Preserve attribution and share-alike obligations.'
  },
  MANAKKUDAVAR: {
    ta: 'மணக்குடவர் உரை',
    en: 'Manakkudavar Urai',
    sourceName: 'Project Madurai',
    sourceUrl: 'https://www.projectmadurai.org/pm_etexts/pdf/pm0650.pdf',
    licenseName: 'Project Madurai distribution terms',
    licenseUrl: 'https://www.projectmadurai.org/pm_etexts/pdf/pm0650.pdf',
    attributionText:
      'Project Madurai (pm0650.pdf) — original header page must be retained. Verify reuse terms before extraction or republication.',
    shareAlikeRequired: false,
    requiresHeaderRetention: true,
    defaultLicenseNote:
      'Awaiting reuse-term verification and authorised import from Project Madurai pm0650.pdf. Original header page must be retained.'
  }
};

export interface SectionDefinition {
  id: number;
  code: SectionCode;
  nameTa: string;
  nameEn: string;
  chapterCount: number;
  kuralCount: number;
  startKural: number;
  endKural: number;
}

export const SECTIONS: SectionDefinition[] = [
  {
    id: 1,
    code: 'VIRTUE',
    nameTa: 'அறத்துப்பால்',
    nameEn: 'Virtue',
    chapterCount: 38,
    kuralCount: 380,
    startKural: 1,
    endKural: 380
  },
  {
    id: 2,
    code: 'WEALTH',
    nameTa: 'பொருட்பால்',
    nameEn: 'Wealth',
    chapterCount: 70,
    kuralCount: 700,
    startKural: 381,
    endKural: 1080
  },
  {
    id: 3,
    code: 'LOVE',
    nameTa: 'காமத்துப்பால்',
    nameEn: 'Love',
    chapterCount: 25,
    kuralCount: 250,
    startKural: 1081,
    endKural: 1330
  }
];

export interface ChapterDefinition {
  number: number;
  sectionId: number;
  nameTa: string;
  nameEn: string;
  startKural: number;
  endKural: number;
}

const RAW_CHAPTERS: ReadonlyArray<readonly [number, number, string, string]> = [
  // அறத்துப்பால் (Virtue) — Chapters 1..38 (Kurals 1..380)
  [1, 1, 'கடவுள் வாழ்த்து', 'The Praise of God'],
  [2, 1, 'வான்சிறப்பு', 'The Blessing of Rain'],
  [3, 1, 'நீத்தார் பெருமை', 'The Greatness of Ascetics'],
  [4, 1, 'அறன்வலியுறுத்தல்', 'Assertion of the Strength of Virtue'],
  [5, 1, 'இல்வாழ்க்கை', 'Domestic Life'],
  [6, 1, 'வாழ்க்கைத் துணைநலம்', 'The Goodness of the Helpmeet'],
  [7, 1, 'மக்கட்பேறு', 'The Wealth of Children'],
  [8, 1, 'அன்புடைமை', 'The Possession of Love'],
  [9, 1, 'விருந்தோம்பல்', 'Hospitality'],
  [10, 1, 'இனியவை கூறல்', 'The Utterance of Pleasant Words'],
  [11, 1, 'செய்ந்நன்றி அறிதல்', 'Gratitude'],
  [12, 1, 'நடுவு நிலைமை', 'Impartiality'],
  [13, 1, 'அடக்கமுடைமை', 'The Possession of Self-restraint'],
  [14, 1, 'ஒழுக்கமுடைமை', 'The Possession of Decorum'],
  [15, 1, 'பிறனில் விழையாமை', 'Not Coveting Another’s Wife'],
  [16, 1, 'பொறையுடைமை', 'The Possession of Patience'],
  [17, 1, 'அழுக்காறாமை', 'Not Envying'],
  [18, 1, 'வெஃகாமை', 'Not Coveting'],
  [19, 1, 'புறங்கூறாமை', 'Not Backbiting'],
  [20, 1, 'பயனில சொல்லாமை', 'Not Speaking Profitless Words'],
  [21, 1, 'தீவினையச்சம்', 'Dread of Evil Deeds'],
  [22, 1, 'ஒப்புரவறிதல்', 'Duty to Society'],
  [23, 1, 'ஈகை', 'Giving'],
  [24, 1, 'புகழ்', 'Renown'],
  [25, 1, 'அருளுடைமை', 'Compassion'],
  [26, 1, 'புலால் மறுத்தல்', 'Abstinence from Flesh'],
  [27, 1, 'தவம்', 'Penance'],
  [28, 1, 'கூடா ஒழுக்கம்', 'Imposture'],
  [29, 1, 'கள்ளாமை', 'The Absence of Fraud'],
  [30, 1, 'வாய்மை', 'Veracity'],
  [31, 1, 'வெகுளாமை', 'Not Being Angry'],
  [32, 1, 'இன்னா செய்யாமை', 'Not Doing Evil'],
  [33, 1, 'கொல்லாமை', 'Not Killing'],
  [34, 1, 'நிலையாமை', 'Instability'],
  [35, 1, 'துறவு', 'Renunciation'],
  [36, 1, 'மெய்யுணர்தல்', 'Truth-Consciousness'],
  [37, 1, 'அவாவறுத்தல்', 'Curbing of Desire'],
  [38, 1, 'ஊழ்', 'Fate'],

  // பொருட்பால் (Wealth) — Chapters 39..108 (Kurals 381..1080)
  [39, 2, 'இறைமாட்சி', 'The Greatness of a King'],
  [40, 2, 'கல்வி', 'Learning'],
  [41, 2, 'கல்லாமை', 'Ignorance'],
  [42, 2, 'கேள்வி', 'Hearing'],
  [43, 2, 'அறிவுடைமை', 'The Possession of Knowledge'],
  [44, 2, 'குற்றங்கடிதல்', 'The Correction of Faults'],
  [45, 2, 'பெரியாரைத் துணைக்கோடல்', 'Seeking the Aid of Great Men'],
  [46, 2, 'சிற்றினம் சேராமை', 'Avoiding Mean Associations'],
  [47, 2, 'தெரிந்து செயல்வகை', 'Acting after Due Consideration'],
  [48, 2, 'வலியறிதல்', 'The Knowledge of Power'],
  [49, 2, 'காலமறிதல்', 'Knowing the Fitting Time'],
  [50, 2, 'இடனறிதல்', 'Knowing the Place'],
  [51, 2, 'தெரிந்து தெளிதல்', 'Selection and Confidence'],
  [52, 2, 'தெரிந்து வினையாடல்', 'Selection and Employment'],
  [53, 2, 'சுற்றந்தழால்', 'Cherishing One’s Kindred'],
  [54, 2, 'பொச்சாவாமை', 'Unforgetfulness'],
  [55, 2, 'செங்கோன்மை', 'The Right Sceptre'],
  [56, 2, 'கொடுங்கோன்மை', 'The Cruel Sceptre'],
  [57, 2, 'வெருவந்த செய்யாமை', 'Absence of Terrorism'],
  [58, 2, 'கண்ணோட்டம்', 'Benignity'],
  [59, 2, 'ஒற்றாடல்', 'Detectives'],
  [60, 2, 'ஊக்கமுடைமை', 'Energy'],
  [61, 2, 'மடியின்மை', 'Unsluggishness'],
  [62, 2, 'ஆள்வினையுடைமை', 'Manly Effort'],
  [63, 2, 'இடுக்கண் அழியாமை', 'Hopefulness in Trouble'],
  [64, 2, 'அமைச்சு', 'The Office of Minister'],
  [65, 2, 'சொல்வன்மை', 'Power in Speech'],
  [66, 2, 'வினைத்தூய்மை', 'Purity in Action'],
  [67, 2, 'வினைத்திட்பம்', 'Power in Action'],
  [68, 2, 'வினைசெயல்வகை', 'Modes of Action'],
  [69, 2, 'தூது', 'The Envoy'],
  [70, 2, 'மன்னரைச் சேர்ந்தொழுதல்', 'Conduct in the Presence of the King'],
  [71, 2, 'குறிப்பறிதல்', 'The Knowledge of Indications'],
  [72, 2, 'அவையறிதல்', 'The Knowledge of the Council Chamber'],
  [73, 2, 'அவையஞ்சாமை', 'Not to Dread the Council'],
  [74, 2, 'நாடு', 'The Land'],
  [75, 2, 'அரண்', 'The Fortification'],
  [76, 2, 'பொருள்செயல்வகை', 'Way of Accumulating Wealth'],
  [77, 2, 'படைமாட்சி', 'The Excellence of an Army'],
  [78, 2, 'படைச்செருக்கு', 'Military Spirit'],
  [79, 2, 'நட்பு', 'Friendship'],
  [80, 2, 'நட்பாராய்தல்', 'Investigation in Forming Friendships'],
  [81, 2, 'பழைமை', 'Familiarity'],
  [82, 2, 'தீ நட்பு', 'Evil Friendship'],
  [83, 2, 'கூடா நட்பு', 'Unreal Friendship'],
  [84, 2, 'பேதைமை', 'Folly'],
  [85, 2, 'புல்லறிவாண்மை', 'Ignorance'],
  [86, 2, 'இகல்', 'Hostility'],
  [87, 2, 'பகைமாட்சி', 'The Might of Hatred'],
  [88, 2, 'பகைத்திறம் தெரிதல்', 'Knowing the Quality of Hate'],
  [89, 2, 'உட்பகை', 'Enmity Within'],
  [90, 2, 'பெரியாரைப் பிழையாமை', 'Not Offending the Great'],
  [91, 2, 'பெண்வழிச்சேறல்', 'Being Led by Women'],
  [92, 2, 'வரைவின் மகளிர்', 'Wanton Women'],
  [93, 2, 'கள்ளுண்ணாமை', 'Not Drinking Palm-Wine'],
  [94, 2, 'சூது', 'Gambling'],
  [95, 2, 'மருந்து', 'Medicine'],
  [96, 2, 'குடிமை', 'Nobility'],
  [97, 2, 'மானம்', 'Honour'],
  [98, 2, 'பெருமை', 'Greatness'],
  [99, 2, 'சான்றாண்மை', 'Perfectness'],
  [100, 2, 'பண்புடைமை', 'Courtesy'],
  [101, 2, 'நன்றியில் செல்வம்', 'Wealth without Benefaction'],
  [102, 2, 'நாணுடைமை', 'Shame'],
  [103, 2, 'குடிசெயல்வகை', 'The Way of Maintaining the Family'],
  [104, 2, 'உழவு', 'Farming'],
  [105, 2, 'நல்குரவு', 'Poverty'],
  [106, 2, 'இரவு', 'Mendicancy'],
  [107, 2, 'இரவச்சம்', 'The Dread of Mendicancy'],
  [108, 2, 'கயமை', 'Baseness'],

  // காமத்துப்பால் (Love) — Chapters 109..133 (Kurals 1081..1330)
  [109, 3, 'தகையணங்குறுத்தல்', 'The Pre-marital Love'],
  [110, 3, 'குறிப்பறிதல்', 'Recognition of the Signs'],
  [111, 3, 'புணர்ச்சி மகிழ்தல்', 'Rejoicing in the Embrace'],
  [112, 3, 'நலம்புனைந்து உரைத்தல்', 'The Praise of Her Beauty'],
  [113, 3, 'காதற் சிறப்புரைத்தல்', 'Declaration of Love’s Special Excellence'],
  [114, 3, 'நாணுத் துறவுரைத்தல்', 'The Abandonment of Reserve'],
  [115, 3, 'அலரறிவுறுத்தல்', 'The Announcement of the Rumour'],
  [116, 3, 'பிரிவாற்றாமை', 'Separation Unendurable'],
  [117, 3, 'படர்மெலிந்திரங்கல்', 'Complainings'],
  [118, 3, 'கண்விதுப்பழிதல்', 'Eyes Consumed with Grief'],
  [119, 3, 'பசப்புறுபருவரல்', 'The Pallid Hue'],
  [120, 3, 'தனிப்படர்மிகுதி', 'The Solitary Anguish'],
  [121, 3, 'நினைந்தவர் புலம்பல்', 'Sad Memories'],
  [122, 3, 'கனவுநிலையுரைத்தல்', 'The Visions of the Night'],
  [123, 3, 'பொழுதுகண்டிரங்கல்', 'Lamentations at Eventide'],
  [124, 3, 'உறுப்புநலனழிதல்', 'Wasting Away'],
  [125, 3, 'நெஞ்சொடுகிளத்தல்', 'Soliloquy'],
  [126, 3, 'நிறையழிதல்', 'Reserve Overcome'],
  [127, 3, 'அவர்வயின் விதும்பல்', 'Mutual Desire'],
  [128, 3, 'குறிப்பறிவுறுத்தல்', 'The Reading of the Signs'],
  [129, 3, 'புணர்ச்சி விதும்பல்', 'Desire for Reunion'],
  [130, 3, 'நெஞ்சொடு புலத்தல்', 'Expostulation with Oneself'],
  [131, 3, 'புலவி', 'Pouting'],
  [132, 3, 'புலவி நுணுக்கம்', 'Feigned Anger'],
  [133, 3, 'ஊடலுவகை', 'The Pleasures of ‘Temporary Variance’']
];

export const CHAPTERS: ChapterDefinition[] = RAW_CHAPTERS.map(([number, sectionId, nameTa, nameEn]) => ({
  number,
  sectionId,
  nameTa,
  nameEn,
  startKural: (number - 1) * 10 + 1,
  endKural: number * 10
}));

export const TOTAL_KURALS = 1330;
export const TOTAL_CHAPTERS = 133;
export const TOTAL_SECTIONS = 3;

export function getChapterForKural(kuralNumber: number): ChapterDefinition {
  const chapterNumber = Math.ceil(kuralNumber / 10);
  const chapter = CHAPTERS[chapterNumber - 1];
  if (!chapter) {
    throw new Error(`Invalid kural number: ${kuralNumber}`);
  }
  return chapter;
}

export function getSectionById(sectionId: number): SectionDefinition {
  const section = SECTIONS.find((s) => s.id === sectionId);
  if (!section) {
    throw new Error(`Invalid section id: ${sectionId}`);
  }
  return section;
}
