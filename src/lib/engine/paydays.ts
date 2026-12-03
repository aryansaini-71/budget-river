// Step 1 (docs/03): every payday in the plan month, marked base or bonus.
import {
  clampDay,
  dayOfMonth,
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
}

export interface PaycheckOverride {
  date: ISODate;
  scheduleId: string;
  amountCents: number;
}

export interface Payday {
  date: ISODate;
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
      // docs/02: semi-monthly means the 1st and the 15th.
      return [clampDay(ym.year, ym.month, 1), clampDay(ym.year, ym.month, 15)];
    case "monthly":
      return [clampDay(ym.year, ym.month, dayOfMonth(s.anchorDate))];
  }
}

export function paydaysInMonth(
  schedule: PaySchedule,
  ym: YearMonth,
  overrides: PaycheckOverride[],
): Payday[] {
  const base = BASE_COUNT[schedule.frequency];
  return datesInMonth(schedule, ym).map((date, i) => {
    const override = overrides.find(
      (o) => o.scheduleId === schedule.id && o.date === date,
    );
    return {
      date,
      scheduleId: schedule.id,
      amountCents: override ? override.amountCents : schedule.amountCents,
      // Paydays beyond the base count are bonus paychecks (the later ones).
      kind: i < base ? "base" : "bonus",
      overridden: Boolean(override),
    };
  });
}
