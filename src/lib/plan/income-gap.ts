// "Your bills are bigger than your income by $X/month." (docs/02 validation):
// a warning only; the plan still runs with a dry channel.
import { fixedMonthlyNeed } from "@/lib/engine/reserve";
import { mulDivFloor } from "@/lib/money";
import type { EngineInput } from "@/lib/engine";
import type { PaySchedule } from "@/lib/engine/paydays";

const PER_YEAR = { weekly: 52, biweekly: 26, semimonthly: 24, monthly: 12 } as const;

/** Average take-home per month (rounded down). */
export function monthlyIncomeCents(schedules: PaySchedule[]): number {
  return schedules.reduce((sum, s) => sum + mulDivFloor(s.amountCents, PER_YEAR[s.frequency], 12), 0);
}

/** How much the month's fixed need (bills, essentials, minimums) is above income; 0 if it isn't. */
export function incomeGapCents(input: EngineInput): number {
  return Math.max(0, fixedMonthlyNeed(input).totalCents - monthlyIncomeCents(input.paySchedules));
}
