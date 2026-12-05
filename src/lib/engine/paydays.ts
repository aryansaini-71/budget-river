// Step 1 (docs/03): every payday in the plan month, marked base or bonus.
import {
  addDays,
  clampDay,
  dayOfMonth,
  monthEnd,
  monthStart,
  parseDate,
  repeatingDatesInMonth,
  type ISODate,
  type YearMonth,
} from "./dates";

export type Frequency = "weekly" | "biweekly" | "semimonthly" | "monthly";

export interface PaySchedule {
  id: string;
  amountCents: number;
  frequency: Frequency;
  anchorDate: ISODate; // a known payday
  /** Semi-monthly only: the 1st & 15th (default) or the 15th & last day. */
  semimonthlyPattern?: "1_15" | "15_last";
}

/** One paycheck that's different: matched by its normal date. */
export interface PaycheckOverride {
  date: ISODate; // the normal payday
  scheduleId: string;
  amountCents?: number; // a different amount
  newDate?: ISODate; // "Paid on a different day?": when the money arrives
}

export interface Payday {
  /**
   * The day the plan credits this paycheck: the day it's paid, kept inside
   * the plan month (paid in the previous month → the 1st; in the next → the last day).
   */
  date: ISODate;
  normalDate: ISODate; // the schedule's date (what overrides match)
  paidDate: ISODate; // when the money actually arrives
  scheduleId: string;
  amountCents: number;
  kind: "base" | "bonus";
  overridden: boolean;
}

/** How many paychecks a month normally has for this frequency. */
export const BASE_COUNT: Record<Frequency, number> = {
  weekly: 4,
  biweekly: 2,
  semimonthly: 2,
  monthly: 1,
};

function datesInMonth(s: PaySchedule, ym: YearMonth): ISODate[] {
  switch (s.frequency) {
    case "weekly":
      return repeatingDatesInMonth(s.anchorDate, 7, ym);
    case "biweekly":
      return repeatingDatesInMonth(s.anchorDate, 14, ym);
    case "semimonthly":
      return (s.semimonthlyPattern === "15_last" ? [15, 31] : [1, 15]).map((d) => clampDay(ym.year, ym.month, d));
    case "monthly":
      return [clampDay(ym.year, ym.month, dayOfMonth(s.anchorDate))];
  }
}

/** Saturday or Sunday → the Friday before (monthly and semi-monthly paydays). */
function beforeWeekend(date: ISODate): ISODate {
  const weekday = (parseDate(date) + 4) % 7; // 1970-01-01 was a Thursday; 0 = Sunday
  return weekday === 6 ? addDays(date, -1) : weekday === 0 ? addDays(date, -2) : date;
}

export function paydaysInMonth(
  schedule: PaySchedule,
  ym: YearMonth,
  overrides: PaycheckOverride[],
): Payday[] {
  const base = BASE_COUNT[schedule.frequency];
  const first = monthStart(ym.year, ym.month);
  const last = monthEnd(ym.year, ym.month);
  const movesOffWeekends = schedule.frequency === "monthly" || schedule.frequency === "semimonthly";
  return datesInMonth(schedule, ym).map((normalDate, i) => {
    const scheduled = movesOffWeekends ? beforeWeekend(normalDate) : normalDate;
    const override = overrides.find(
      (o) => o.scheduleId === schedule.id && o.date === normalDate,
    );
    const paidDate = override?.newDate ?? scheduled;
    return {
      date: paidDate < first ? first : paidDate > last ? last : paidDate,
      normalDate,
      paidDate,
      scheduleId: schedule.id,
      amountCents: override?.amountCents ?? schedule.amountCents,
      // Paydays beyond the base count are bonus paychecks (the later ones).
      kind: i < base ? "base" : "bonus",
      overridden: Boolean(override),
    };
  });
}
