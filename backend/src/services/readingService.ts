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
import type { NotificationService } from './notificationService.js';

export function createReadingService(
  prisma: PrismaClient,
  clock: () => Date,
  notifications?: NotificationService
) {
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

    if (notifications) {
      await notifications
        .handleReadingCompleted({
          userId,
          assignmentId: assignment.id,
          kuralNumber: assignment.kuralId,
          assignedDate: assignedDateStr,
          localDate: todayStr,
          streak
        })
        .catch(() => undefined);
    }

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

  /**
   * Full month calendar for the visual reading calendar. Derives every cell from the
   * user's persisted daily assignments and completion records — never from client state.
   * Distinguishes assigned reading date, completion timestamp, current local date,
   * missed readings, and recovered readings.
   */
  async function getReadingCalendar(userId: string, month?: string) {
    const { user, todayStr, startStr, elapsedDays } = await syncUserAssignments(userId);
    const targetMonth =
      month && /^\d{4}-(0[1-9]|1[0-2])$/.test(month) ? month : getMonthPrefix(todayStr);

    const [assignments, streak] = await Promise.all([
      prisma.dailyAssignment.findMany({
        where: { userId },
        orderBy: { assignedDate: 'asc' },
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

    const byDate = new Map<string, (typeof assignments)[number]>();
    for (const a of assignments) {
      byDate.set(dbDateToDateString(a.assignedDate), a);
    }

    const [year, monthNumber] = targetMonth.split('-').map(Number) as [number, number];
    const daysInMonth = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
    const days = [];

    for (let day = 1; day <= daysInMonth; day++) {
      const date = `${targetMonth}-${String(day).padStart(2, '0')}`;
      const assignment = byDate.get(date);
      const isToday = date === todayStr;
      const isFuture = date > todayStr;

      if (assignment) {
        const completion = assignment.completion;
        let status: 'COMPLETED_ON_TIME' | 'COMPLETED_LATE' | 'TODAY_PENDING' | 'MISSED' | 'FUTURE';
        if (completion) {
          status = completion.wasOnTime ? 'COMPLETED_ON_TIME' : 'COMPLETED_LATE';
        } else if (isToday) {
          status = 'TODAY_PENDING';
        } else if (isFuture) {
          status = 'FUTURE';
        } else {
          status = 'MISSED';
        }

        days.push({
          date,
          status,
          isToday,
          isFuture,
          kuralNumber: assignment.kural.number,
          assignmentId: assignment.id,
          dayNumber: assignment.dayNumber,
          assignedDate: date,
          completedDate: completion ? dbDateToDateString(completion.completedDate) : null,
          completedAt: completion ? completion.completedAt.toISOString() : null,
          wasOnTime: completion?.wasOnTime ?? null,
          line1Ta: assignment.kural.line1Ta,
          line2Ta: assignment.kural.line2Ta,
          contentStatus: assignment.kural.contentStatus,
          chapter: assignment.kural.chapter,
          section: assignment.kural.section
        });
        continue;
      }

      let status: 'FUTURE' | 'BEFORE_JOURNEY' | 'NO_ASSIGNMENT';
      if (isFuture) status = 'FUTURE';
      else if (date < startStr) status = 'BEFORE_JOURNEY';
      else status = 'NO_ASSIGNMENT';

      days.push({
        date,
        status,
        isToday,
        isFuture,
        kuralNumber: null,
        assignmentId: null,
        dayNumber: null,
        assignedDate: date,
        completedDate: null,
        completedAt: null,
        wasOnTime: null,
        line1Ta: null,
        line2Ta: null,
        contentStatus: null,
        chapter: null,
        section: null
      });
    }

    const totalCompletedDays = assignments.filter((a) => Boolean(a.completion)).length;
    const totalMissedDays = assignments.filter((a) => {
      const assignedDate = dbDateToDateString(a.assignedDate);
      return !a.completion && assignedDate < todayStr;
    }).length;
    const totalAssignedDays = assignments.length;
    const monthScheduledDays = days.filter((d) => d.assignmentId !== null && d.date <= todayStr).length;
    const monthCompletedDays = days.filter(
      (d) => d.status === 'COMPLETED_ON_TIME' || d.status === 'COMPLETED_LATE'
    ).length;

    const round1 = (value: number) => Math.round(value * 1000) / 10;

    return {
      month: targetMonth,
      todayDate: todayStr,
      timezone: user.timezone,
      journeyStartDate: startStr,
      journeyEnded: elapsedDays > TOTAL_KURALS,
      days,
      stats: {
        currentStreak: streak.currentStreak,
        longestStreak: streak.longestStreak,
        totalCompletedDays,
        totalMissedDays,
        totalAssignedDays,
        onTimeDaysCompleted: streak.onTimeDaysCompleted,
        lastCompletedAssignedDate: streak.lastCompletedAssignedDate,
        monthlyCompletedDays: monthCompletedDays,
        monthlyScheduledDays: monthScheduledDays,
        monthlyCompletionPercent: monthScheduledDays
          ? round1(monthCompletedDays / monthScheduledDays)
          : 0,
        overallConsistencyPercent: totalAssignedDays
          ? round1(totalCompletedDays / totalAssignedDays)
          : 0,
        totalCompleted: streak.totalCompleted
      }
    };
  }

  return {
    syncUserAssignments,
    getTodayReading,
    completeReading,
    getPendingReadings,
    getStreakSummary,
    getReadingHistory,
    getReadingCalendar
  };
}
