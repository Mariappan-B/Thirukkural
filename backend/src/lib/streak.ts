import { addCalendarDays, diffCalendarDays } from './date.js';

export interface StreakComputationResult {
  currentStreak: number;
  longestStreak: number;
  lastCompletedAssignedDate: string | null;
}

/**
 * Deterministically computes personal or group streak from the set of calendar dates (YYYY-MM-DD)
 * that qualified as on-time completed days.
 *
 * Rules enforced:
 * - Only unique on-time calendar dates count (multiple completions on the same day = 1 streak day).
 * - If today is completed on time, streak extends backwards from today.
 * - If today is not yet completed, streak stays alive if yesterday was completed on time.
 * - Missing yesterday (and today) breaks currentStreak to 0.
 * - longestStreak never shrinks below previousLongest.
 * - Completing an older missed day later (not on-time) is excluded from onTimeDates, so it cannot restore a broken streak.
 */
export function computeStreak(
  onTimeDatesInput: Iterable<string>,
  todayDate: string,
  previousLongest: number = 0
): StreakComputationResult {
  const uniqueDates = Array.from(new Set(onTimeDatesInput))
    .filter((d) => d <= todayDate)
    .sort();

  if (uniqueDates.length === 0) {
    return {
      currentStreak: 0,
      longestStreak: Math.max(0, previousLongest),
      lastCompletedAssignedDate: null
    };
  }

  const dateSet = new Set(uniqueDates);

  // Longest consecutive run across all recorded on-time dates
  let longest = 1;
  let run = 1;
  for (let i = 1; i < uniqueDates.length; i++) {
    const diff = diffCalendarDays(uniqueDates[i]!, uniqueDates[i - 1]!);
    if (diff === 1) {
      run += 1;
      if (run > longest) longest = run;
    } else if (diff > 1) {
      run = 1;
    }
  }

  // Current active streak anchored to today (or yesterday if today is still pending)
  const yesterday = addCalendarDays(todayDate, -1);
  let anchor: string | null = null;
  if (dateSet.has(todayDate)) {
    anchor = todayDate;
  } else if (dateSet.has(yesterday)) {
    anchor = yesterday;
  }

  let currentStreak = 0;
  if (anchor !== null) {
    let cursor = anchor;
    while (dateSet.has(cursor)) {
      currentStreak += 1;
      cursor = addCalendarDays(cursor, -1);
    }
  }

  return {
    currentStreak,
    longestStreak: Math.max(previousLongest, longest),
    lastCompletedAssignedDate: uniqueDates[uniqueDates.length - 1] ?? null
  };
}

export interface CircleDayEvaluationInput {
  assignedDate: string;
  eligibleMemberCount: number;
  onTimeCompletedMemberCount: number;
}

/**
 * A circle day counts toward the group consistency streak ONLY when:
 * 1. There was at least 1 eligible member in that day's snapshot.
 * 2. Every eligible member in that snapshot completed the day's Kural on time.
 */
export function getCirclePerfectOnTimeDates(days: CircleDayEvaluationInput[]): string[] {
  return days
    .filter(
      (d) =>
        d.eligibleMemberCount > 0 &&
        d.onTimeCompletedMemberCount >= d.eligibleMemberCount
    )
    .map((d) => d.assignedDate);
}
