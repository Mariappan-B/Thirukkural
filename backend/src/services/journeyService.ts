import type { PrismaClient } from '#prisma';
import {
  SECTIONS,
  TOTAL_CHAPTERS,
  TOTAL_KURALS,
  getChapterForKural
} from '../content/catalog.js';
import { addCalendarDays, dbDateToDateString } from '../lib/date.js';
import { AppError } from '../lib/errors.js';
import { KURAL_INCLUDE, formatKural } from './kuralService.js';
import type { createReadingService } from './readingService.js';

export type ChapterJourneyStatus = 'COMPLETED' | 'CURRENT' | 'AVAILABLE' | 'LOCKED';

interface ChapterRow {
  number: number;
  sectionId: number;
  nameTa: string;
  nameEn: string;
  startKural: number;
  endKural: number;
}

interface CompletionInfo {
  assignmentId: string;
  assignedDate: string;
  completed: boolean;
  completedDate: string | null;
  completedAt: string | null;
  wasOnTime: boolean | null;
}

function chapterStatusFrom(
  chapter: Pick<ChapterRow, 'startKural' | 'endKural'>,
  completionByKural: Map<number, CompletionInfo>,
  maxAssignedKural: number,
  todayKural: number | null
): { status: ChapterJourneyStatus; completedCount: number } {
  let completedCount = 0;
  for (let kural = chapter.startKural; kural <= chapter.endKural; kural++) {
    if (completionByKural.get(kural)?.completed) completedCount += 1;
  }
  const total = chapter.endKural - chapter.startKural + 1;

  if (completedCount >= total) {
    return { status: 'COMPLETED', completedCount };
  }
  if (
    todayKural !== null &&
    todayKural >= chapter.startKural &&
    todayKural <= chapter.endKural
  ) {
    return { status: 'CURRENT', completedCount };
  }
  if (chapter.startKural <= maxAssignedKural) {
    return { status: 'AVAILABLE', completedCount };
  }
  return { status: 'LOCKED', completedCount };
}

/**
 * Learning journey read model. Every chapter state is computed from persisted daily
 * assignments and completion records. Nothing here invents progress or unlocks content
 * outside the existing sequential daily-reading rules.
 */
export function createJourneyService(
  prisma: PrismaClient,
  _clock: () => Date,
  readingService: ReturnType<typeof createReadingService>
) {
  async function loadJourneyState(userId: string) {
    const { user, todayStr, startStr, elapsedDays } = await readingService.syncUserAssignments(userId);

    const [chapters, assignments, streak] = await Promise.all([
      prisma.chapter.findMany({ orderBy: { number: 'asc' } }) as Promise<ChapterRow[]>,
      prisma.dailyAssignment.findMany({
        where: { userId },
        orderBy: { assignedDate: 'asc' },
        include: { completion: true }
      }),
      readingService.getStreakSummary(userId)
    ]);

    const completionByKural = new Map<number, CompletionInfo>();
    let maxAssignedKural = 0;
    for (const a of assignments) {
      if (a.kuralId > maxAssignedKural) maxAssignedKural = a.kuralId;
      const assignedDate = dbDateToDateString(a.assignedDate);
      const completion = a.completion;
      completionByKural.set(a.kuralId, {
        assignmentId: a.id,
        assignedDate,
        completed: Boolean(completion),
        completedDate: completion ? dbDateToDateString(completion.completedDate) : null,
        completedAt: completion ? completion.completedAt.toISOString() : null,
        wasOnTime: completion ? completion.wasOnTime : null
      });
    }

    const todayKural = elapsedDays <= TOTAL_KURALS ? elapsedDays : null;
    const todayAssignment = todayKural !== null ? completionByKural.get(todayKural) ?? null : null;
    const completedKurals = Array.from(completionByKural.values()).filter((c) => c.completed).length;

    return {
      user,
      todayStr,
      startStr,
      elapsedDays,
      todayKural,
      todayAssignment,
      maxAssignedKural,
      completionByKural,
      chapters,
      completedKurals,
      streak
    };
  }

  function buildChapterNode(
    chapter: ChapterRow,
    state: Awaited<ReturnType<typeof loadJourneyState>>
  ) {
    const { status, completedCount } = chapterStatusFrom(
      chapter,
      state.completionByKural,
      state.maxAssignedKural,
      state.todayKural
    );
    const totalKurals = chapter.endKural - chapter.startKural + 1;
    const firstKural = state.completionByKural.get(chapter.startKural) ?? null;
    const lastKural = state.completionByKural.get(chapter.endKural) ?? null;
    return {
      number: chapter.number,
      sectionId: chapter.sectionId,
      nameTa: chapter.nameTa,
      nameEn: chapter.nameEn,
      startKural: chapter.startKural,
      endKural: chapter.endKural,
      totalKurals,
      completedKurals: completedCount,
      remainingKurals: Math.max(totalKurals - completedCount, 0),
      progressPercent: Math.round((completedCount / totalKurals) * 1000) / 10,
      status,
      isAssigned: chapter.startKural <= state.maxAssignedKural,
      unlocksOn:
        status === 'LOCKED'
          ? addCalendarDays(state.startStr, chapter.startKural - 1)
          : firstKural?.assignedDate ?? null,
      completedDate: status === 'COMPLETED' ? lastKural?.completedDate ?? null : null
    };
  }

  async function getJourney(userId: string) {
    const state = await loadJourneyState(userId);
    const sectionMap = new Map(SECTIONS.map((s) => [s.id, s]));
    const chapters = state.chapters.map((chapter) => buildChapterNode(chapter, state));
    const sections = SECTIONS.map((section) => {
      const sectionChapters = chapters.filter((c) => c.sectionId === section.id);
      const completedChapters = sectionChapters.filter((c) => c.status === 'COMPLETED').length;
      const completedKurals = sectionChapters.reduce((sum, c) => sum + c.completedKurals, 0);
      const firstIncomplete = sectionChapters.find((c) => c.status !== 'COMPLETED');
      return {
        id: section.id,
        code: section.code,
        nameTa: section.nameTa,
        nameEn: section.nameEn,
        chapterCount: section.chapterCount,
        kuralCount: section.kuralCount,
        startKural: section.startKural,
        endKural: section.endKural,
        startChapter: sectionChapters[0]?.number ?? null,
        endChapter: sectionChapters[sectionChapters.length - 1]?.number ?? null,
        completedChapters,
        completedKurals,
        totalKurals: section.kuralCount,
        progressPercent:
          section.kuralCount > 0
            ? Math.round((completedKurals / section.kuralCount) * 1000) / 10
            : 0,
        status:
          completedKurals >= section.kuralCount
            ? 'COMPLETED'
            : sectionChapters.some((c) => c.status === 'CURRENT')
              ? 'CURRENT'
              : sectionChapters.some((c) => c.status === 'AVAILABLE')
                ? 'AVAILABLE'
                : 'LOCKED',
        currentChapterNumber: firstIncomplete?.number ?? null
      };
    });

    const completedChapters = chapters.filter((c) => c.status === 'COMPLETED').length;
    const currentChapter =
      chapters.find((c) => c.status === 'CURRENT') ??
      chapters.find((c) => c.status === 'AVAILABLE') ??
      null;
    const nextChapter = chapters.find((c) => c.status === 'LOCKED') ?? null;
    const todayChapter = state.todayKural
      ? getChapterForKural(state.todayKural)
      : null;

    const todayChapterNode = todayChapter
      ? chapters.find((c) => c.number === todayChapter.number) ?? null
      : null;

    return {
      todayDate: state.todayStr,
      timezone: state.user.timezone,
      journeyStartDate: state.startStr,
      journeyEnded: state.elapsedDays > TOTAL_KURALS,
      totalSections: SECTIONS.length,
      totalChapters: TOTAL_CHAPTERS,
      totalKurals: TOTAL_KURALS,
      completedChapters,
      completedKurals: state.completedKurals,
      remainingKurals: Math.max(TOTAL_KURALS - state.completedKurals, 0),
      progressPercent: Math.round((state.completedKurals / TOTAL_KURALS) * 1000) / 10,
      todayKuralNumber: state.todayKural,
      todayCompleted: Boolean(state.todayAssignment?.completed),
      todayChapterNumber: todayChapterNode?.number ?? null,
      currentChapterNumber: currentChapter?.number ?? null,
      nextUnlockChapterNumber: nextChapter?.number ?? null,
      nextUnlockDate: nextChapter?.unlocksOn ?? null,
      chapters,
      sections,
      streak: {
        currentStreak: state.streak.currentStreak,
        longestStreak: state.streak.longestStreak,
        todayCompleted: state.streak.todayCompleted,
        pendingCount: state.streak.pendingCount
      }
    };
  }

  async function getChapterJourney(userId: string, chapterNumber: number) {
    if (!Number.isInteger(chapterNumber) || chapterNumber < 1 || chapterNumber > TOTAL_CHAPTERS) {
      throw new AppError(
        400,
        'INVALID_CHAPTER_NUMBER',
        `Chapter number must be between 1 and ${TOTAL_CHAPTERS}.`
      );
    }

    const state = await loadJourneyState(userId);
    const chapter = state.chapters.find((c) => c.number === chapterNumber);
    if (!chapter) {
      throw new AppError(404, 'CHAPTER_NOT_FOUND', `Chapter ${chapterNumber} was not found.`);
    }

    const kuralRows = await prisma.kural.findMany({
      where: { chapterId: chapterNumber },
      orderBy: { number: 'asc' },
      include: KURAL_INCLUDE
    });

    const section = sectionMapFor(chapter.sectionId);
    const node = buildChapterNode(chapter, state);
    const todayKural = state.todayKural;

    const kurals = kuralRows.map((row) => {
      const info = state.completionByKural.get(row.number) ?? null;
      const canComplete = Boolean(info && !info.completed);
      return {
        ...formatKural(row),
        reading: {
          assignmentId: info?.assignmentId ?? null,
          assignedDate: info?.assignedDate ?? null,
          isAssigned: Boolean(info),
          isToday: info?.assignedDate === state.todayStr || row.number === todayKural,
          completed: Boolean(info?.completed),
          completedDate: info?.completedDate ?? null,
          completedAt: info?.completedAt ?? null,
          wasOnTime: info?.wasOnTime ?? null,
          canComplete
        }
      };
    });

    return {
      chapter: {
        number: chapter.number,
        nameTa: chapter.nameTa,
        nameEn: chapter.nameEn,
        startKural: chapter.startKural,
        endKural: chapter.endKural,
        totalKurals: node.totalKurals,
        completedKurals: node.completedKurals,
        remainingKurals: node.remainingKurals,
        progressPercent: node.progressPercent,
        status: node.status,
        isAssigned: node.isAssigned,
        unlocksOn: node.unlocksOn,
        completedDate: node.completedDate,
        section
      },
      todayDate: state.todayStr,
      timezone: state.user.timezone,
      todayKuralNumber: todayKural,
      todayChapterNumber: todayChapterFor(todayKural),
      kurals
    };
  }

  function sectionMapFor(sectionId: number) {
    const section = SECTIONS.find((s) => s.id === sectionId);
    if (!section) return null;
    return {
      id: section.id,
      code: section.code,
      nameTa: section.nameTa,
      nameEn: section.nameEn
    };
  }

  function todayChapterFor(todayKural: number | null) {
    return todayKural ? getChapterForKural(todayKural).number : null;
  }

  return { getJourney, getChapterJourney };
}

export type JourneyService = ReturnType<typeof createJourneyService>;
