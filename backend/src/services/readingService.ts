import type { PrismaClient } from '#prisma';
import { TOTAL_KURALS } from '../content/catalog.js';
import {
  addCalendarDays,
  dateStringToDbDate,
  dbDateToDateString,
  diffCalendarDays,
  getLocalDateString,
  getMonthPrefix
} from '../lib/date.js';
import { AppError, isPrismaUniqueError } from '../lib/errors.js';
import { computeStreak } from '../lib/streak.js';
import { KURAL_INCLUDE, formatKural } from './kuralService.js';

export function createReadingService(prisma: PrismaClient, clock: () => Date) {
  /**
   * Idempotently ensures every sequential daily assignment from Day 1 up to
   * min(elapsedDaysSinceStart, 1330) exists for the user in their configured timezone.
   * Never restarts after Kural 1330.
   */
  async function syncUserAssignments(userId: string) {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, timezone: true, journeyStartDate: true }
    });
    if (!user) {
      throw new AppError(404, 'USER_NOT_FOUND', 'User not found.');
    }

    const now = clock();
    const todayStr = getLocalDateString(now, user.timezone);
    const startStr = dbDateToDateString(user.journeyStartDate);
    const elapsedDays = Math.max(1, diffCalendarDays(todayStr, startStr) + 1);
    const maxDayToAssign = Math.min(elapsedDays, TOTAL_KURALS);

    const existing = await prisma.dailyAssignment.findMany({
      where: { userId },
      select: { dayNumber: true },
      orderBy: { dayNumber: 'desc' }
    });

    const existingDays = new Set(existing.map((e) => e.dayNumber));
    const missingRows = [];

    for (let day = 1; day <= maxDayToAssign; day++) {
      if (!existingDays.has(day)) {
        const assignedDateStr = addCalendarDays(startStr, day - 1);
        missingRows.push({
          userId,
          kuralId: day,
          dayNumber: day,
          assignedDate: dateStringToDbDate(assignedDateStr),
          timezone: user.timezone
        });
      }
    }

    if (missingRows.length > 0) {
      await prisma.dailyAssignment.createMany({
        data: missingRows,
        skipDuplicates: true
      });
    }

    return {
      user,
      now,
      todayStr,
      startStr,
      elapsedDays,
      maxDayToAssign
    };
  }

  async function recalculateAndPersistStreak(userId: string, todayStr: string) {
    const [completions, stored] = await Promise.all([
      prisma.readingCompletion.findMany({
        where: { userId },
        select: { assignedDate: true, completedDate: true, wasOnTime: true }
      }),
      prisma.readingStreak.findUnique({ where: { userId } })
    ]);

    const onTimeDates = completions
      .filter((c) => c.wasOnTime)
      .map((c) => dbDateToDateString(c.assignedDate));

    const result = computeStreak(onTimeDates, todayStr, stored?.longestStreak ?? 0);

    const updated = await prisma.readingStreak.upsert({
      where: { userId },
      update: {
        currentStreak: result.currentStreak,
        longestStreak: result.longestStreak,
        lastCompletedAssignedDate: result.lastCompletedAssignedDate
          ? dateStringToDbDate(result.lastCompletedAssignedDate)
          : null,
        totalCompleted: completions.length
      },
      create: {
        userId,
        currentStreak: result.currentStreak,
        longestStreak: result.longestStreak,
        lastCompletedAssignedDate: result.lastCompletedAssignedDate
          ? dateStringToDbDate(result.lastCompletedAssignedDate)
          : null,
        totalCompleted: completions.length
      }
    });

    return {
      currentStreak: updated.currentStreak,
      longestStreak: updated.longestStreak,
      totalCompleted: updated.totalCompleted,
      dailyAssignmentsCompleted: completions.length,
      onTimeDaysCompleted: new Set(onTimeDates).size,
      lastCompletedAssignedDate: updated.lastCompletedAssignedDate
        ? dbDateToDateString(updated.lastCompletedAssignedDate)
        : null
    };
  }

  async function getTodayReading(userId: string) {
    const { user, todayStr, elapsedDays } = await syncUserAssignments(userId);

    const [todayAssignment, allAssignments, streak] = await Promise.all([
      elapsedDays <= TOTAL_KURALS
        ? prisma.dailyAssignment.findFirst({
            where: { userId, dayNumber: elapsedDays },
            include: {
              kural: { include: KURAL_INCLUDE },
              completion: true
            }
          })
        : Promise.resolve(null),
      prisma.dailyAssignment.findMany({
        where: { userId },
        orderBy: { dayNumber: 'asc' },
        include: {
          completion: true,
          kural: {
            select: {
              number: true,
              line1Ta: true,
              line2Ta: true,
              contentStatus: true,
              section: { select: { nameTa: true, nameEn: true } },
              chapter: { select: { number: true, nameTa: true, nameEn: true } }
            }
          }
        }
      }),
      recalculateAndPersistStreak(userId, todayStr)
    ]);

    const pendingAssignments = allAssignments.filter((a) => {
      const assignedStr = dbDateToDateString(a.assignedDate);
      return !a.completion && assignedStr < todayStr;
    });

    const totalCompleted = allAssignments.filter((a) => Boolean(a.completion)).length;
    const allKuralsCompleted = totalCompleted >= TOTAL_KURALS;
    const journeyEnded = elapsedDays > TOTAL_KURALS;

    return {
      todayDate: todayStr,
      timezone: user.timezone,
      journeyStartDate: dbDateToDateString(user.journeyStartDate),
      journeyDayNumber: Math.min(elapsedDays, TOTAL_KURALS),
      journeyEnded,
      journeyCompleted: allKuralsCompleted,
      assignment: todayAssignment
        ? {
            id: todayAssignment.id,
            dayNumber: todayAssignment.dayNumber,
            assignedDate: dbDateToDateString(todayAssignment.assignedDate),
            kural: formatKural(todayAssignment.kural),
            completed: Boolean(todayAssignment.completion),
            completedAt: todayAssignment.completion?.completedAt.toISOString() ?? null,
            completedDate: todayAssignment.completion
              ? dbDateToDateString(todayAssignment.completion.completedDate)
              : null,
            wasOnTime: todayAssignment.completion?.wasOnTime ?? null
          }
        : null,
      streak: {
        ...streak,
        todayCompleted: Boolean(todayAssignment?.completion),
        pendingCount: pendingAssignments.length,
        progressPercent: Math.round((totalCompleted / TOTAL_KURALS) * 1000) / 10
      },
      pendingReadings: pendingAssignments.map((p) => ({
        assignmentId: p.id,
        dayNumber: p.dayNumber,
        kuralNumber: p.kural.number,
        assignedDate: dbDateToDateString(p.assignedDate),
        line1Ta: p.kural.line1Ta,
        line2Ta: p.kural.line2Ta,
        contentStatus: p.kural.contentStatus,
        section: p.kural.section,
        chapter: p.kural.chapter
      }))
    };
  }

  /**
   * Explicitly marks an assigned daily Kural as read.
   * Never trusts client clock, kural completion flags, or streak values.
   * Rejects duplicate completion and un-assigned library-only Kurals.
   */
  async function completeReading(userId: string, input: { assignmentId?: string; kuralNumber?: number }) {
    const { user, now, todayStr } = await syncUserAssignments(userId);

    const assignment = input.assignmentId
      ? await prisma.dailyAssignment.findFirst({
          where: { id: input.assignmentId, userId },
          include: { completion: true }
        })
      : input.kuralNumber
        ? await prisma.dailyAssignment.findFirst({
            where: { userId, kuralId: input.kuralNumber },
            include: { completion: true }
          })
        : null;

    if (!assignment) {
      throw new AppError(
        404,
        'ASSIGNMENT_NOT_FOUND',
        'This Kural is not part of your assigned daily reading journey. Browsing the library does not count toward streaks.'
      );
    }

    const assignedDateStr = dbDateToDateString(assignment.assignedDate);
    if (assignedDateStr > todayStr) {
      throw new AppError(400, 'FUTURE_ASSIGNMENT', 'You cannot complete a future reading assignment.');
    }

    if (assignment.completion) {
      throw new AppError(409, 'ALREADY_COMPLETED', 'This reading assignment has already been marked as read.');
    }

    const wasOnTime = assignedDateStr === todayStr;

    let completion;
    try {
      completion = await prisma.$transaction(async (tx) => {
        return tx.readingCompletion.create({
          data: {
            userId,
            assignmentId: assignment.id,
            kuralId: assignment.kuralId,
            assignedDate: assignment.assignedDate,
            completedDate: dateStringToDbDate(todayStr),
            completedAt: now,
            wasOnTime
          }
        });
      });
    } catch (err) {
      if (isPrismaUniqueError(err)) {
        throw new AppError(409, 'ALREADY_COMPLETED', 'This reading assignment has already been marked as read.');
      }
      throw err;
    }

    const streak = await recalculateAndPersistStreak(userId, todayStr);

    return {
      completion: {
        id: completion.id,
        assignmentId: completion.assignmentId,
        kuralNumber: completion.kuralId,
        assignedDate: dbDateToDateString(completion.assignedDate),
        completedDate: dbDateToDateString(completion.completedDate),
        completedAt: completion.completedAt.toISOString(),
        wasOnTime: completion.wasOnTime,
        timezone: user.timezone
      },
      streak
    };
  }

  async function getPendingReadings(userId: string) {
    const { todayStr } = await syncUserAssignments(userId);
    const pending = await prisma.dailyAssignment.findMany({
      where: {
        userId,
        completion: null,
        assignedDate: { lt: dateStringToDbDate(todayStr) }
      },
      orderBy: { assignedDate: 'asc' },
      include: {
        kural: {
          select: {
            number: true,
            line1Ta: true,
            line2Ta: true,
            contentStatus: true,
            section: { select: { nameTa: true, nameEn: true } },
            chapter: { select: { number: true, nameTa: true, nameEn: true } }
          }
        }
      }
    });

    return {
      todayDate: todayStr,
      count: pending.length,
      items: pending.map((p) => ({
        assignmentId: p.id,
        dayNumber: p.dayNumber,
        kuralNumber: p.kural.number,
        assignedDate: dbDateToDateString(p.assignedDate),
        line1Ta: p.kural.line1Ta,
        line2Ta: p.kural.line2Ta,
        contentStatus: p.kural.contentStatus,
        section: p.kural.section,
        chapter: p.kural.chapter
      }))
    };
  }

  async function getStreakSummary(userId: string) {
    const { user, todayStr, elapsedDays } = await syncUserAssignments(userId);
    const [streak, pendingCount, todayAssignment] = await Promise.all([
      recalculateAndPersistStreak(userId, todayStr),
      prisma.dailyAssignment.count({
        where: {
          userId,
          completion: null,
          assignedDate: { lt: dateStringToDbDate(todayStr) }
        }
      }),
      elapsedDays <= TOTAL_KURALS
        ? prisma.dailyAssignment.findFirst({
            where: { userId, dayNumber: elapsedDays },
            include: { completion: true }
          })
        : Promise.resolve(null)
    ]);

    return {
      ...streak,
      todayDate: todayStr,
      timezone: user.timezone,
      journeyDayNumber: Math.min(elapsedDays, TOTAL_KURALS),
      journeyCompleted: streak.totalCompleted >= TOTAL_KURALS,
      totalKurals: TOTAL_KURALS,
      progressPercent: Math.round((streak.totalCompleted / TOTAL_KURALS) * 1000) / 10,
      pendingCount,
      todayCompleted: Boolean(todayAssignment?.completion)
    };
  }

  async function getReadingHistory(userId: string, month?: string) {
    const { user, todayStr } = await syncUserAssignments(userId);
    const targetMonth = month && /^\d{4}-\d{2}$/.test(month) ? month : getMonthPrefix(todayStr);

    const [assignments, streak] = await Promise.all([
      prisma.dailyAssignment.findMany({
        where: { userId },
        orderBy: { assignedDate: 'desc' },
        include: {
          completion: true,
          kural: {
            select: {
              number: true,
              line1Ta: true,
              line2Ta: true,
              contentStatus: true,
              section: { select: { nameTa: true, nameEn: true } },
              chapter: { select: { number: true, nameTa: true, nameEn: true } }
            }
          }
        }
      }),
      recalculateAndPersistStreak(userId, todayStr)
    ]);

    const items = assignments.map((a) => {
      const assignedDate = dbDateToDateString(a.assignedDate);
      const completedDate = a.completion ? dbDateToDateString(a.completion.completedDate) : null;
      const status = a.completion
        ? a.completion.wasOnTime
          ? 'COMPLETED_ON_TIME'
          : 'COMPLETED_LATE'
        : assignedDate < todayStr
          ? 'PENDING'
          : 'TODAY_PENDING';

      return {
        assignmentId: a.id,
        dayNumber: a.dayNumber,
        kuralNumber: a.kural.number,
        assignedDate,
        completedDate,
        completedAt: a.completion?.completedAt.toISOString() ?? null,
        wasOnTime: a.completion?.wasOnTime ?? null,
        status,
        line1Ta: a.kural.line1Ta,
        line2Ta: a.kural.line2Ta,
        section: a.kural.section,
        chapter: a.kural.chapter
      };
    });

    const calendarDays = items
      .filter((item) => item.assignedDate.startsWith(targetMonth))
      .map((item) => ({
        date: item.assignedDate,
        kuralNumber: item.kuralNumber,
        status: item.status,
        completedDate: item.completedDate
      }))
      .reverse();

    const pendingCount = items.filter((i) => i.status === 'PENDING').length;

    return {
      month: targetMonth,
      todayDate: todayStr,
      timezone: user.timezone,
      summary: {
        ...streak,
        pendingCount,
        totalAssigned: items.length
      },
      calendarDays,
      items
    };
  }

  return {
    syncUserAssignments,
    getTodayReading,
    completeReading,
    getPendingReadings,
    getStreakSummary,
    getReadingHistory
  };
}
