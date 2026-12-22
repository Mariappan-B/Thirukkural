export const DEFAULT_TIMEZONE = 'Asia/Kolkata';

const DATE_ONLY_REGEX = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Validate an IANA timezone string using Intl.DateTimeFormat.
 */
export function isValidTimezone(tz: string): boolean {
  try {
    Intl.DateTimeFormat(undefined, { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

/**
 * Returns YYYY-MM-DD for the given instant in the specified IANA timezone.
 */
export function getLocalDateString(instant: Date, timezone: string = DEFAULT_TIMEZONE): string {
  const tz = isValidTimezone(timezone) ? timezone : DEFAULT_TIMEZONE;
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  });
  const parts = formatter.formatToParts(instant);
  const year = parts.find((p) => p.type === 'year')?.value;
  const month = parts.find((p) => p.type === 'month')?.value;
  const day = parts.find((p) => p.type === 'day')?.value;
  if (!year || !month || !day) {
    throw new Error(`Could not format date for timezone ${tz}`);
  }
  return `${year}-${month}-${day}`;
}

/**
 * Converts a YYYY-MM-DD string to a UTC midnight Date suitable for Prisma @db.Date columns.
 */
export function dateStringToDbDate(dateStr: string): Date {
  if (!DATE_ONLY_REGEX.test(dateStr)) {
    throw new Error(`Invalid date string: ${dateStr}`);
  }
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(Date.UTC(y!, m! - 1, d!));
}

/**
 * Converts a Prisma @db.Date value (UTC midnight Date) back to YYYY-MM-DD.
 */
export function dbDateToDateString(date: Date): string {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const day = String(date.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Returns the whole-day difference (a - b) between two YYYY-MM-DD strings.
 */
export function diffCalendarDays(a: string, b: string): number {
  const msA = dateStringToDbDate(a).getTime();
  const msB = dateStringToDbDate(b).getTime();
  return Math.round((msA - msB) / 86_400_000);
}

/**
 * Adds a signed integer number of calendar days to a YYYY-MM-DD string.
 */
export function addCalendarDays(dateStr: string, days: number): string {
  const dt = dateStringToDbDate(dateStr);
  dt.setUTCDate(dt.getUTCDate() + days);
  return dbDateToDateString(dt);
}

/**
 * Returns the local 24-hour clock time as HH:mm for the given instant in the timezone.
 */
export function getLocalTimeHHmm(instant: Date, timezone: string = DEFAULT_TIMEZONE): string {
  const tz = isValidTimezone(timezone) ? timezone : DEFAULT_TIMEZONE;
  const formatter = new Intl.DateTimeFormat('en-GB', {
    timeZone: tz,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23'
  });
  const parts = formatter.formatToParts(instant);
  const hour = parts.find((p) => p.type === 'hour')?.value ?? '00';
  const minute = parts.find((p) => p.type === 'minute')?.value ?? '00';
  return `${hour}:${minute}`;
}

/**
 * Converts an HH:mm string to minutes since local midnight. Returns null when invalid.
 */
export function parseHhMm(value: string): number | null {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(value);
  if (!match) return null;
  return Number(match[1]) * 60 + Number(match[2]);
}

/**
 * True when localTime (HH:mm) falls inside quiet hours. Supports windows crossing midnight.
 */
export function isWithinQuietHours(
  localTime: string,
  quietStart: string,
  quietEnd: string
): boolean {
  const current = parseHhMm(localTime);
  const start = parseHhMm(quietStart);
  const end = parseHhMm(quietEnd);
  if (current === null || start === null || end === null) return false;
  if (start === end) return false;
  if (start < end) return current >= start && current < end;
  return current >= start || current < end;
}

/**
 * Returns the YYYY-MM month string for a YYYY-MM-DD date string.
 */
export function getMonthPrefix(dateStr: string): string {
  return dateStr.slice(0, 7);
}
