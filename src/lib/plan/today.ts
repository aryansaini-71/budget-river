import type { ISODate } from "@/lib/engine/dates";

export const DEFAULT_TIMEZONE = "America/Edmonton";

/** "YYYY-MM-DD" for `now` in `timeZone` (CLAUDE.md rule 9: dates in the user's timezone). */
export function todayIn(timeZone: string, now: Date): ISODate {
  const format = (tz: string) =>
    new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
  try {
    return format(timeZone);
  } catch {
    return format(DEFAULT_TIMEZONE); // RangeError: not a valid IANA timezone
  }
}
