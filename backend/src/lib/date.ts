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
 * Returns the YYYY-MM month string for a YYYY-MM-DD date string.
 */
export function getMonthPrefix(dateStr: string): string {
  return dateStr.slice(0, 7);
}
