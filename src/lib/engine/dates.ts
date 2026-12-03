// Calendar helpers for the engine. Dates are plain "YYYY-MM-DD" strings,
// so there are no time zones or clocks involved (the engine never reads
// the current time — callers pass dates in).

export type ISODate = string;
export interface YearMonth {
  year: number;
  month: number; // 1–12
}

const MS_PER_DAY = 86_400_000;
const pad = (n: number, w = 2) => String(n).padStart(w, "0");

/** Days since 1970-01-01 for a date, so dates can be added and compared as numbers. */
export function parseDate(iso: ISODate): number {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) throw new Error(`Bad date "${iso}" (want YYYY-MM-DD)`);
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (mo < 1 || mo > 12 || d < 1 || d > daysInMonth(y, mo)) {
    throw new Error(`Bad date "${iso}"`);
  }
  // Date.UTC is a pure calculation here: it doesn't read the clock.
  return Date.UTC(y, mo - 1, d) / MS_PER_DAY;
}

export function formatDate(dayNumber: number): ISODate {
  const dt = new Date(dayNumber * MS_PER_DAY);
  return `${pad(dt.getUTCFullYear(), 4)}-${pad(dt.getUTCMonth() + 1)}-${pad(dt.getUTCDate())}`;
}

export function addDays(iso: ISODate, days: number): ISODate {
  return formatDate(parseDate(iso) + days);
}

export function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

export function monthStart(year: number, month: number): ISODate {
  return `${pad(year, 4)}-${pad(month)}-01`;
}

export function monthEnd(year: number, month: number): ISODate {
  return `${pad(year, 4)}-${pad(month)}-${pad(daysInMonth(year, month))}`;
}

/** Day `day` of the month, or the last day if the month is shorter (e.g. 31 → Feb 28). */
export function clampDay(year: number, month: number, day: number): ISODate {
  return `${pad(year, 4)}-${pad(month)}-${pad(Math.min(day, daysInMonth(year, month)))}`;
}

export function nextMonth({ year, month }: YearMonth): YearMonth {
  return month === 12 ? { year: year + 1, month: 1 } : { year, month: month + 1 };
}

export function dayOfMonth(iso: ISODate): number {
  return Number(iso.slice(8, 10));
}

/**
 * Every date in the month that is `anchor` plus a whole number of
 * `stepDays` steps (forwards or backwards). Used for weekly/biweekly
 * paydays and bills.
 */
export function repeatingDatesInMonth(
  anchor: ISODate,
  stepDays: number,
  { year, month }: YearMonth,
): ISODate[] {
  const start = parseDate(monthStart(year, month));
  const end = parseDate(monthEnd(year, month));
  const a = parseDate(anchor);
  // First step on or after the month start.
  const offset = (((a - start) % stepDays) + stepDays) % stepDays;
  const out: ISODate[] = [];
  for (let d = start + offset; d <= end; d += stepDays) out.push(formatDate(d));
  return out;
}
