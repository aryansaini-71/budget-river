// Steps 2–3 (docs/03): the month's fixed need F and the reserve R each
// base paycheck sends to bills. Anything that funds bills rounds UP.
import { ceilDiv, mulDivCeil } from "../money";
import type { YearMonth } from "./dates";
import { BASE_COUNT, type PaySchedule } from "./paydays";
import type { Bill, EngineInput } from "./types";

/** Months from the plan month to the bill's due month, counting the due month (1–12). */
export function monthsUntilDue(plan: YearMonth, dueMonth: number): number {
  return ((dueMonth - plan.month + 12) % 12) + 1;
}

/** A bill's share of one month (Step 2). */
export function billMonthlyCents(bill: Bill, plan: YearMonth): number {
  switch (bill.frequency) {
    case "monthly":
      return bill.amountCents;
    case "weekly":
      return mulDivCeil(bill.amountCents, 52, 12);
    case "biweekly":
      return mulDivCeil(bill.amountCents, 26, 12);
    case "yearly": {
      if (bill.dueMonth == null) throw new Error(`Yearly bill "${bill.name}" needs dueMonth`);
      const stillNeeded = Math.max(0, bill.amountCents - (bill.setAsideCents ?? 0));
      return ceilDiv(stillNeeded, monthsUntilDue(plan, bill.dueMonth));
    }
  }
}

export interface FixedNeed {
  totalCents: number; // F
  poolBillsCents: number; // monthly/weekly/biweekly bills (paid from the pool)
  yearlySetAsideCents: number; // yearly bills (go to their own set-asides)
  essentialsCents: number;
  debtMinimumsCents: number;
  rolloverCents: number;
}

/**
 * Step 2: F = bills + essentials + debt minimums + rollover.
 * Step 6: while any debt remains, paid-off debts' minimums stay in F as rollover.
 */
export function fixedMonthlyNeed(input: EngineInput): FixedNeed {
  let poolBillsCents = 0;
  let yearlySetAsideCents = 0;
  for (const bill of input.bills) {
    const monthly = billMonthlyCents(bill, input.month);
    if (bill.frequency === "yearly") yearlySetAsideCents += monthly;
    else poolBillsCents += monthly;
  }
  const essentialsCents = input.essentials.reduce((s, e) => s + e.monthlyCents, 0);
  const debtMinimumsCents = input.debts
    .filter((d) => d.balanceCents > 0)
    .reduce((s, d) => s + d.minPaymentCents, 0);
  const anyDebtLeft = input.debts.some((d) => d.balanceCents > 0);
  const rolloverCents = anyDebtLeft
    ? input.debts.filter((d) => d.balanceCents <= 0).reduce((s, d) => s + d.minPaymentCents, 0)
    : 0;
  return {
    totalCents:
      poolBillsCents + yearlySetAsideCents + essentialsCents + debtMinimumsCents + rolloverCents,
    poolBillsCents,
    yearlySetAsideCents,
    essentialsCents,
    debtMinimumsCents,
    rolloverCents,
  };
}

/**
 * Step 3: reserve per base paycheck for each schedule.
 * Each schedule carries a share of F in proportion to its base monthly income:
 * R_i = ceil(F × baseIncome_i / (Σ baseIncome × baseCount_i)).
 */
export function reservePerPaycheck(
  fCents: number,
  schedules: PaySchedule[],
): Record<string, number> {
  const baseIncome = schedules.map((s) => s.amountCents * BASE_COUNT[s.frequency]);
  const totalIncome = baseIncome.reduce((a, b) => a + b, 0);
  const out: Record<string, number> = {};
  if (totalIncome === 0) return out;
  schedules.forEach((s, i) => {
    out[s.id] = mulDivCeil(fCents, baseIncome[i], totalIncome * BASE_COUNT[s.frequency]);
  });
  return out;
}

/**
 * Split an amount across schedules by their share of base monthly income
 * (the same weights as R). Each share rounds UP; the last schedule takes
 * what's left, so the parts add up to the total exactly.
 */
export function splitByIncome(totalCents: number, schedules: PaySchedule[]): Record<string, number> {
  const baseIncome = schedules.map((s) => s.amountCents * BASE_COUNT[s.frequency]);
  const totalIncome = baseIncome.reduce((a, b) => a + b, 0);
  const out: Record<string, number> = {};
  if (totalIncome === 0) return out;
  let left = totalCents;
  schedules.forEach((s, i) => {
    const share = i === schedules.length - 1 ? left : Math.min(left, mulDivCeil(totalCents, baseIncome[i], totalIncome));
    out[s.id] = share;
    left -= share;
  });
  return out;
}
