import { z } from 'zod';
import {
  AUTHORISED_AUTHORS,
  CHAPTERS,
  SECTIONS,
  TOTAL_CHAPTERS,
  TOTAL_KURALS,
  TOTAL_SECTIONS,
  buildKuralSourceUrl,
  getChapterForKural
} from './catalog.js';

export interface ContentValidationIssue {
  level: 'error' | 'warning';
  code: string;
  kuralNumber?: number;
  message: string;
}

export interface KuralValidationRecord {
  number: number;
  sectionId: number;
  chapterId: number;
  line1Ta: string | null;
  line2Ta: string | null;
  sourceUrl: string;
  explanations: Array<{
    author: string;
    textTa: string | null;
    status: string;
    rightsVerified: boolean;
    sourceName?: string | null;
    sourceUrl?: string | null;
    licenseName?: string | null;
    attributionText?: string | null;
    shareAlikeRequired?: boolean;
    headerRetained?: boolean;
  }>;
}

export interface ContentValidationReport {
  isComplete: boolean;
  isStructurallyValid: boolean;
  checkedAt: string;
  summary: {
    totalSections: number;
    totalChapters: number;
    totalKurals: number;
    kuralsWithCouplet: number;
    kuralsWithBothAuthorisedCommentaries: number;
    kuralsAwaitingImport: number;
    duplicateKuralNumbers: number;
    unauthorizedAuthorsFound: number;
    missingAttributionCount: number;
    errorCount: number;
    warningCount: number;
  };
  missingCoupletNumbers: number[];
  missingParimelazhagarNumbers: number[];
  missingManakkudavarNumbers: number[];
  issues: ContentValidationIssue[];
}

export const importExplanationSchema = z
  .object({
    author: z.enum(AUTHORISED_AUTHORS),
    textTa: z.string().min(1),
    sourceName: z.string().min(1).max(200).optional(),
    sourceUrl: z.string().url().optional(),
    licenseName: z.string().min(1).max(200).optional(),
    licenseUrl: z.string().url().optional(),
    attributionText: z.string().min(5).max(500).optional(),
    shareAlikeRequired: z.boolean().optional(),
    headerRetained: z.boolean().optional(),
    rightsVerified: z.boolean().default(false),
    licenseNote: z.string().max(500).optional()
  })
  .strict();

export const importKuralSchema = z
  .object({
    number: z.number().int().min(1).max(TOTAL_KURALS),
    line1Ta: z.string().min(1),
    line2Ta: z.string().min(1),
    sectionTa: z.string().min(1).optional(),
    chapterTa: z.string().min(1).optional(),
    sourceUrl: z.string().url(),
    explanations: z.array(importExplanationSchema).max(2)
  })
  .strict();

export const importBundleSchema = z
  .object({
    sourceDescription: z.string().min(5).max(500),
    rightsAttestation: z.string().min(10).max(1000),
    importedBy: z.string().min(2).max(120),
    kurals: z.array(importKuralSchema).min(1).max(TOTAL_KURALS)
  })
  .strict();

/**
 * Pure validator checking structure, exact 1,330 Kural coverage, exact 2 commentary authors,
 * no duplicates, correct section/chapter mapping, and rights verification.
 */
export function validateContentDataset(params: {
  sectionCount: number;
  chapterCount: number;
  kurals: KuralValidationRecord[];
}): ContentValidationReport {
  const issues: ContentValidationIssue[] = [];
  const seenNumbers = new Set<number>();
  let duplicateCount = 0;
  let unauthorizedAuthorsFound = 0;
  let missingAttributionCount = 0;
  let kuralsWithCouplet = 0;
  let kuralsWithBothAuthorisedCommentaries = 0;
  let kuralsAwaitingImport = 0;
  const missingCoupletNumbers: number[] = [];
  const missingParimelazhagarNumbers: number[] = [];
  const missingManakkudavarNumbers: number[] = [];

  if (params.sectionCount !== TOTAL_SECTIONS) {
    issues.push({
      level: 'error',
      code: 'SECTION_COUNT_MISMATCH',
      message: `Expected ${TOTAL_SECTIONS} sections, found ${params.sectionCount}.`
    });
  }

  if (params.chapterCount !== TOTAL_CHAPTERS) {
    issues.push({
      level: 'error',
      code: 'CHAPTER_COUNT_MISMATCH',
      message: `Expected ${TOTAL_CHAPTERS} chapters, found ${params.chapterCount}.`
    });
  }

  if (params.kurals.length !== TOTAL_KURALS) {
    issues.push({
      level: 'error',
      code: 'KURAL_COUNT_MISMATCH',
      message: `Expected exactly ${TOTAL_KURALS} Kural records, found ${params.kurals.length}.`
    });
  }

  const allowedAuthors = new Set<string>(AUTHORISED_AUTHORS);

  for (const kural of params.kurals) {
    if (seenNumbers.has(kural.number)) {
      duplicateCount += 1;
      issues.push({
        level: 'error',
        code: 'DUPLICATE_KURAL_NUMBER',
        kuralNumber: kural.number,
        message: `Duplicate Kural number ${kural.number}.`
      });
      continue;
    }
    seenNumbers.add(kural.number);

    if (kural.number < 1 || kural.number > TOTAL_KURALS) {
      issues.push({
        level: 'error',
        code: 'INVALID_KURAL_NUMBER',
        kuralNumber: kural.number,
        message: `Kural number ${kural.number} is outside 1..${TOTAL_KURALS}.`
      });
      continue;
    }

    const expectedChapter = getChapterForKural(kural.number);
    if (kural.chapterId !== expectedChapter.number) {
      issues.push({
        level: 'error',
        code: 'CHAPTER_ASSOCIATION_MISMATCH',
        kuralNumber: kural.number,
        message: `Kural ${kural.number} should belong to chapter ${expectedChapter.number}, found ${kural.chapterId}.`
      });
    }
    if (kural.sectionId !== expectedChapter.sectionId) {
      issues.push({
        level: 'error',
        code: 'SECTION_ASSOCIATION_MISMATCH',
        kuralNumber: kural.number,
        message: `Kural ${kural.number} should belong to section ${expectedChapter.sectionId}, found ${kural.sectionId}.`
      });
    }

    const expectedUrl = buildKuralSourceUrl(kural.number);
    if (kural.sourceUrl !== expectedUrl) {
      issues.push({
        level: 'warning',
        code: 'SOURCE_URL_MISMATCH',
        kuralNumber: kural.number,
        message: `Expected reference URL ${expectedUrl}, found ${kural.sourceUrl}.`
      });
    }

    const hasCouplet = Boolean(kural.line1Ta?.trim() && kural.line2Ta?.trim());
    if (hasCouplet) {
      kuralsWithCouplet += 1;
    } else {
      missingCoupletNumbers.push(kural.number);
    }

    const authorSeen = new Set<string>();
    let hasParimelazhagar = false;
    let hasManakkudavar = false;

    for (const exp of kural.explanations) {
      if (!allowedAuthors.has(exp.author)) {
        unauthorizedAuthorsFound += 1;
        issues.push({
          level: 'error',
          code: 'UNAUTHORIZED_COMMENTARY_AUTHOR',
          kuralNumber: kural.number,
          message: `Unauthorized commentary author "${exp.author}" on Kural ${kural.number}. Only PARIMELAZHAGAR and MANAKKUDAVAR are permitted.`
        });
        continue;
      }
      if (authorSeen.has(exp.author)) {
        issues.push({
          level: 'error',
          code: 'DUPLICATE_EXPLANATION_AUTHOR',
          kuralNumber: kural.number,
          message: `Duplicate ${exp.author} commentary on Kural ${kural.number}.`
        });
        continue;
      }
      authorSeen.add(exp.author);

      const hasAttributionMetadata = Boolean(
        exp.sourceUrl?.trim() && exp.licenseName?.trim() && exp.attributionText?.trim()
      );
      if (exp.status === 'VERIFIED' && exp.rightsVerified && !hasAttributionMetadata) {
        missingAttributionCount += 1;
        issues.push({
          level: 'error',
          code: 'MISSING_ATTRIBUTION_METADATA',
          kuralNumber: kural.number,
          message: `Verified ${exp.author} commentary on Kural ${kural.number} is missing required sourceUrl, licenseName, or attributionText.`
        });
      }

      if (exp.author === 'PARIMELAZHAGAR' && exp.status === 'VERIFIED' && exp.rightsVerified && !exp.shareAlikeRequired) {
        issues.push({
          level: 'error',
          code: 'MISSING_SHARE_ALIKE_FLAG',
          kuralNumber: kural.number,
          message: `PARIMELAZHAGAR commentary on Kural ${kural.number} must record shareAlikeRequired=true under CC BY-SA 4.0.`
        });
      }

      if (exp.author === 'MANAKKUDAVAR' && exp.status === 'VERIFIED' && exp.rightsVerified && !exp.headerRetained) {
        issues.push({
          level: 'error',
          code: 'MISSING_HEADER_RETENTION_FLAG',
          kuralNumber: kural.number,
          message: `MANAKKUDAVAR commentary on Kural ${kural.number} must confirm headerRetained=true per Project Madurai distribution terms.`
        });
      }

      const hasVerifiedText =
        Boolean(exp.textTa?.trim()) &&
        exp.status === 'VERIFIED' &&
        exp.rightsVerified &&
        hasAttributionMetadata &&
        (exp.author === 'PARIMELAZHAGAR' ? Boolean(exp.shareAlikeRequired) : Boolean(exp.headerRetained));

      if (exp.author === 'PARIMELAZHAGAR' && hasVerifiedText) hasParimelazhagar = true;
      if (exp.author === 'MANAKKUDAVAR' && hasVerifiedText) hasManakkudavar = true;
    }

    if (!hasParimelazhagar) missingParimelazhagarNumbers.push(kural.number);
    if (!hasManakkudavar) missingManakkudavarNumbers.push(kural.number);

    if (hasCouplet && hasParimelazhagar && hasManakkudavar) {
      kuralsWithBothAuthorisedCommentaries += 1;
    } else {
      kuralsAwaitingImport += 1;
    }
  }

  for (let n = 1; n <= TOTAL_KURALS; n++) {
    if (!seenNumbers.has(n)) {
      issues.push({
        level: 'error',
        code: 'MISSING_KURAL_RECORD',
        kuralNumber: n,
        message: `Missing Kural record ${n}.`
      });
    }
  }

  // Verify section/chapter totals in catalog match spec
  const expectedSectionSum = SECTIONS.reduce((sum, s) => sum + s.kuralCount, 0);
  const expectedChapterSum = CHAPTERS.length;
  if (expectedSectionSum !== TOTAL_KURALS || expectedChapterSum !== TOTAL_CHAPTERS) {
    issues.push({
      level: 'error',
      code: 'CATALOG_INVARIANT_BROKEN',
      message: 'Internal catalog invariant failed.'
    });
  }

  const errorCount = issues.filter((i) => i.level === 'error').length;
  const warningCount = issues.filter((i) => i.level === 'warning').length;
  const isStructurallyValid = errorCount === 0;
  const isComplete =
    isStructurallyValid &&
    kuralsWithCouplet === TOTAL_KURALS &&
    kuralsWithBothAuthorisedCommentaries === TOTAL_KURALS &&
    unauthorizedAuthorsFound === 0;

  return {
    isComplete,
    isStructurallyValid,
    checkedAt: new Date().toISOString(),
    summary: {
      totalSections: params.sectionCount,
      totalChapters: params.chapterCount,
      totalKurals: params.kurals.length,
      kuralsWithCouplet,
      kuralsWithBothAuthorisedCommentaries,
      kuralsAwaitingImport,
      duplicateKuralNumbers: duplicateCount,
      unauthorizedAuthorsFound,
      missingAttributionCount,
      errorCount,
      warningCount
    },
    missingCoupletNumbers,
    missingParimelazhagarNumbers,
    missingManakkudavarNumbers,
    issues
  };
}

// CLI execution
async function runCli(): Promise<void> {
  const { prisma } = await import('../config/prisma.js');
  try {
    const [sectionCount, chapterCount, kurals] = await Promise.all([
      prisma.section.count(),
      prisma.chapter.count(),
      prisma.kural.findMany({
        orderBy: { number: 'asc' },
        select: {
          number: true,
          sectionId: true,
          chapterId: true,
          line1Ta: true,
          line2Ta: true,
          sourceUrl: true,
          explanations: {
            select: {
              author: true,
              textTa: true,
              status: true,
              rightsVerified: true,
              sourceName: true,
              sourceUrl: true,
              licenseName: true,
              attributionText: true,
              shareAlikeRequired: true,
              headerRetained: true
            }
          }
        }
      })
    ]);

    const report = validateContentDataset({ sectionCount, chapterCount, kurals });
    console.log(JSON.stringify({
      ...report,
      missingCoupletNumbers: `${report.missingCoupletNumbers.length} missing`,
      missingParimelazhagarNumbers: `${report.missingParimelazhagarNumbers.length} missing`,
      missingManakkudavarNumbers: `${report.missingManakkudavarNumbers.length} missing`,
      issues: report.issues.slice(0, 25)
    }, null, 2));

    if (!report.isComplete) {
      console.error(
        `\nContent library is NOT complete yet: ${report.summary.kuralsWithBothAuthorisedCommentaries}/${TOTAL_KURALS} Kurals have verified couplet + both authorised commentaries.`
      );
      process.exitCode = 1;
    } else {
      console.log(`\nPASS: All ${TOTAL_KURALS} Kurals and both authorised commentaries passed validation.`);
    }
  } finally {
    await prisma.$disconnect();
  }
}

const isDirectRun = process.argv[1]?.replace(/\\/g, '/').endsWith('/content/validate.ts') ||
  process.argv[1]?.replace(/\\/g, '/').endsWith('/content/validate.js');

if (isDirectRun) {
  runCli().catch((err) => {
    console.error('Validation failed:', err);
    process.exit(1);
  });
}
