import { describe, expect, it } from 'vitest';
import {
  addCalendarDays,
  diffCalendarDays,
  getLocalDateString
} from '../src/lib/date.js';
import {
  computeStreak,
  getCirclePerfectOnTimeDates
} from '../src/lib/streak.js';

describe('Timezone & date boundary helpers (Asia/Kolkata)', () => {
  it('distinguishes 23:59 IST and 00:01 IST across UTC midnight boundary', () => {
    // 2026-12-01T18:29:00Z === 2026-12-01 23:59 IST
    const beforeMidnightIst = new Date('2026-12-01T18:29:00.000Z');
    // 2026-12-01T18:31:00Z === 2026-12-02 00:01 IST
    const afterMidnightIst = new Date('2026-12-01T18:31:00.000Z');

    expect(getLocalDateString(beforeMidnightIst, 'Asia/Kolkata')).toBe('2026-12-01');
    expect(getLocalDateString(afterMidnightIst, 'Asia/Kolkata')).toBe('2026-12-02');
    expect(diffCalendarDays('2026-12-02', '2026-12-01')).toBe(1);
    expect(addCalendarDays('2026-12-01', 1329)).toBe('2030-07-22');
  });

  it('respects alternate timezones independently', () => {
    const instant = new Date('2026-12-01T20:00:00.000Z');
    expect(getLocalDateString(instant, 'Asia/Kolkata')).toBe('2026-12-02');
    expect(getLocalDateString(instant, 'America/New_York')).toBe('2026-12-01');
  });
});

describe('Personal streak calculation rules', () => {
  it('counts consecutive on-time days ending today', () => {
    const result = computeStreak(['2026-12-01', '2026-12-02', '2026-12-03'], '2026-12-03', 0);
    expect(result.currentStreak).toBe(3);
    expect(result.longestStreak).toBe(3);
    expect(result.lastCompletedAssignedDate).toBe('2026-12-03');
  });

  it('keeps streak alive if today is still pending and yesterday was completed', () => {
    const result = computeStreak(['2026-12-01', '2026-12-02'], '2026-12-03', 2);
    expect(result.currentStreak).toBe(2);
    expect(result.longestStreak).toBe(2);
  });

  it('deduplicates multiple entries for the same day', () => {
    const result = computeStreak(['2026-12-01', '2026-12-01', '2026-12-02'], '2026-12-02', 0);
    expect(result.currentStreak).toBe(2);
    expect(result.longestStreak).toBe(2);
  });

  it('resets current streak when a day is missed while preserving longest streak', () => {
    const result = computeStreak(
      ['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-05'],
      '2026-12-05',
      3
    );
    expect(result.currentStreak).toBe(1);
    expect(result.longestStreak).toBe(3);
  });

  it('breaks current streak to 0 when both yesterday and today are missed', () => {
    const result = computeStreak(['2026-12-01', '2026-12-02'], '2026-12-05', 5);
    expect(result.currentStreak).toBe(0);
    expect(result.longestStreak).toBe(5);
  });
});

describe('Group streak perfect day rules', () => {
  it('requires every eligible member to complete on time for a perfect day', () => {
    const perfect = getCirclePerfectOnTimeDates([
      { assignedDate: '2026-12-01', eligibleMemberCount: 3, onTimeCompletedMemberCount: 3 },
      { assignedDate: '2026-12-02', eligibleMemberCount: 3, onTimeCompletedMemberCount: 2 },
      { assignedDate: '2026-12-03', eligibleMemberCount: 4, onTimeCompletedMemberCount: 4 },
      { assignedDate: '2026-12-04', eligibleMemberCount: 0, onTimeCompletedMemberCount: 0 }
    ]);
    expect(perfect).toEqual(['2026-12-01', '2026-12-03']);
  });
});
