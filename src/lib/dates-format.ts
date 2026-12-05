// Date display for the UI. Dates are "YYYY-MM-DD" calendar days, so they're
// formatted in UTC to avoid shifting by the viewer's timezone.
import type { ISODate, YearMonth } from "@/lib/engine/dates";

const day = new Intl.DateTimeFormat("en-CA", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });
const monthYear = new Intl.DateTimeFormat("en-CA", { month: "long", year: "numeric", timeZone: "UTC" });

const toUtc = (iso: ISODate) => new Date(`${iso}T00:00:00Z`);

/** "2027-01-22" → "Fri, Jan 22" */
export function formatDay(iso: ISODate): string {
  return day.format(toUtc(iso)).replace(".", "");
}

/** "2029-03-14" or {year, month} → "March 2029" (debt-free dates: month + year, docs/04). */
export function formatMonthYear(when: ISODate | YearMonth): string {
  const iso = typeof when === "string" ? when : `${when.year}-${String(when.month).padStart(2, "0")}-01`;
  return monthYear.format(toUtc(iso));
}
