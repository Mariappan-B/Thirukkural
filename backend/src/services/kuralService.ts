import type { ContentStatus, ExplanationAuthor, PrismaClient } from '#prisma';
import { AUTHOR_LABELS, TOTAL_KURALS } from '../content/catalog.js';
import { validateContentDataset } from '../content/validate.js';
import { AppError } from '../lib/errors.js';

export interface SerializedExplanation {
  author: ExplanationAuthor;
  authorLabelTa: string;
  authorLabelEn: string;
  textTa: string | null;
  status: ContentStatus;
  sourceName: string;
  sourceUrl: string;
  licenseName: string;
  licenseUrl: string;
  attributionText: string;
  shareAlikeRequired: boolean;
  headerRetained: boolean;
  rightsVerified: boolean;
  licenseNote: string | null;
}

export interface SerializedKural {
  number: number;
  line1Ta: string | null;
  line2Ta: string | null;
  contentStatus: ContentStatus;
  sourceUrl: string;
  rightsVerified: boolean;
  section: {
    id: number;
    code: string;
    nameTa: string;
    nameEn: string;
  };
  chapter: {
    number: number;
    nameTa: string;
    nameEn: string;
  };
  explanations: SerializedExplanation[];
  prevKural: number | null;
  nextKural: number | null;
}

export function formatKural(record: {
  number: number;
  line1Ta: string | null;
  line2Ta: string | null;
  contentStatus: ContentStatus;
  sourceUrl: string;
  rightsVerified: boolean;
  section: { id: number; code: string; nameTa: string; nameEn: string };
  chapter: { number: number; nameTa: string; nameEn: string };
  explanations: Array<{
    author: ExplanationAuthor;
    textTa: string | null;
    status: ContentStatus;
    sourceName: string | null;
    sourceUrl: string;
    licenseName: string | null;
    licenseUrl: string | null;
    attributionText: string | null;
    shareAlikeRequired: boolean;
    headerRetained: boolean;
    rightsVerified: boolean;
    licenseNote: string | null;
  }>;
}): SerializedKural {
  // Always return strictly Parimelazhagar first, then Manakkudavar.
  const order: ExplanationAuthor[] = ['PARIMELAZHAGAR', 'MANAKKUDAVAR'];
  const expMap = new Map(record.explanations.map((e) => [e.author, e]));
  const explanations: SerializedExplanation[] = order.map((author) => {
    const found = expMap.get(author);
    const defaults = AUTHOR_LABELS[author];
    return {
      author,
      authorLabelTa: defaults.ta,
      authorLabelEn: defaults.en,
      textTa: found?.rightsVerified ? found.textTa : null,
      status: found?.status ?? 'AWAITING_AUTHORISED_IMPORT',
      sourceName: found?.sourceName ?? defaults.sourceName,
      sourceUrl: found?.sourceUrl ?? defaults.sourceUrl,
      licenseName: found?.licenseName ?? defaults.licenseName,
      licenseUrl: found?.licenseUrl ?? defaults.licenseUrl,
      attributionText: found?.attributionText ?? defaults.attributionText,
      shareAlikeRequired: found?.shareAlikeRequired ?? defaults.shareAlikeRequired,
      headerRetained: found?.headerRetained ?? false,
      rightsVerified: found?.rightsVerified ?? false,
      licenseNote: found?.licenseNote ?? defaults.defaultLicenseNote
    };
  });

  return {
    number: record.number,
    line1Ta: record.line1Ta,
    line2Ta: record.line2Ta,
    contentStatus: record.contentStatus,
    sourceUrl: record.sourceUrl,
    rightsVerified: record.rightsVerified,
    section: record.section,
    chapter: record.chapter,
    explanations,
    prevKural: record.number > 1 ? record.number - 1 : null,
    nextKural: record.number < TOTAL_KURALS ? record.number + 1 : null
  };
}

export const KURAL_INCLUDE = {
  section: {
    select: { id: true, code: true, nameTa: true, nameEn: true }
  },
  chapter: {
    select: { number: true, nameTa: true, nameEn: true }
  },
  explanations: {
    select: {
      author: true,
      textTa: true,
      status: true,
      sourceName: true,
      sourceUrl: true,
      licenseName: true,
      licenseUrl: true,
      attributionText: true,
      shareAlikeRequired: true,
      headerRetained: true,
      rightsVerified: true,
      licenseNote: true
    }
  }
} as const;

export function createKuralService(prisma: PrismaClient) {
  async function getSections() {
    return prisma.section.findMany({
      orderBy: { id: 'asc' },
      select: {
        id: true,
        code: true,
        nameTa: true,
        nameEn: true,
        chapterCount: true,
        kuralCount: true,
        startKural: true,
        endKural: true
      }
    });
  }

  async function getChapters(sectionId?: number) {
    return prisma.chapter.findMany({
      where: sectionId ? { sectionId } : undefined,
      orderBy: { number: 'asc' },
      select: {
        number: true,
        sectionId: true,
        nameTa: true,
        nameEn: true,
        startKural: true,
        endKural: true,
        section: {
          select: { id: true, code: true, nameTa: true, nameEn: true }
        }
      }
    });
  }

  async function listKurals(query: {
    sectionId?: number;
    chapterId?: number;
    search?: string;
    page: number;
    limit: number;
  }) {
    const where: Record<string, unknown> = {};
    if (query.sectionId) where.sectionId = query.sectionId;
    if (query.chapterId) where.chapterId = query.chapterId;

    if (query.search) {
      const trimmed = query.search.trim();
      if (/^\d+$/.test(trimmed)) {
        const num = Number(trimmed);
        if (num >= 1 && num <= TOTAL_KURALS) {
          where.number = num;
        } else {
          return {
            items: [],
            pagination: { page: query.page, limit: query.limit, total: 0, totalPages: 0 }
          };
        }
      } else if (trimmed.length > 0) {
        where.OR = [
          { line1Ta: { contains: trimmed, mode: 'insensitive' } },
          { line2Ta: { contains: trimmed, mode: 'insensitive' } },
          { chapter: { nameTa: { contains: trimmed, mode: 'insensitive' } } },
          { chapter: { nameEn: { contains: trimmed, mode: 'insensitive' } } }
        ];
      }
    }

    const skip = (query.page - 1) * query.limit;
    const [total, rows] = await Promise.all([
      prisma.kural.count({ where }),
      prisma.kural.findMany({
        where,
        orderBy: { number: 'asc' },
        skip,
        take: query.limit,
        include: KURAL_INCLUDE
      })
    ]);

    return {
      items: rows.map(formatKural),
      pagination: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages: Math.ceil(total / query.limit)
      }
    };
  }

  async function getKuralByNumber(kuralNumber: number): Promise<SerializedKural> {
    if (!Number.isInteger(kuralNumber) || kuralNumber < 1 || kuralNumber > TOTAL_KURALS) {
      throw new AppError(400, 'INVALID_KURAL_NUMBER', `Kural number must be between 1 and ${TOTAL_KURALS}.`);
    }

    const record = await prisma.kural.findUnique({
      where: { number: kuralNumber },
      include: KURAL_INCLUDE
    });

    if (!record) {
      throw new AppError(404, 'KURAL_NOT_FOUND', `Kural ${kuralNumber} was not found.`);
    }

    return formatKural(record);
  }

  async function getChapterKurals(chapterNumber: number) {
    if (!Number.isInteger(chapterNumber) || chapterNumber < 1 || chapterNumber > 133) {
      throw new AppError(400, 'INVALID_CHAPTER_NUMBER', 'Chapter number must be between 1 and 133.');
    }

    const chapter = await prisma.chapter.findUnique({
      where: { number: chapterNumber },
      include: {
        section: { select: { id: true, code: true, nameTa: true, nameEn: true } }
      }
    });

    if (!chapter) {
      throw new AppError(404, 'CHAPTER_NOT_FOUND', `Chapter ${chapterNumber} was not found.`);
    }

    const kurals = await prisma.kural.findMany({
      where: { chapterId: chapterNumber },
      orderBy: { number: 'asc' },
      include: KURAL_INCLUDE
    });

    return {
      chapter: {
        number: chapter.number,
        nameTa: chapter.nameTa,
        nameEn: chapter.nameEn,
        startKural: chapter.startKural,
        endKural: chapter.endKural,
        section: chapter.section
      },
      kurals: kurals.map(formatKural)
    };
  }

  async function getValidationSummary() {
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
    return {
      isComplete: report.isComplete,
      isStructurallyValid: report.isStructurallyValid,
      checkedAt: report.checkedAt,
      summary: report.summary
    };
  }

  return {
    getSections,
    getChapters,
    listKurals,
    getKuralByNumber,
    getChapterKurals,
    getValidationSummary
  };
}
