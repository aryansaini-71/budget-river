// Step 4 (docs/03): the bills pool, day by day.
// Base paychecks pay into the pool; bills and debt minimums are paid out
// on their due dates. Yearly bills never touch the pool (own set-asides).
import { splitEvenly } from "../money";
import { clampDay, repeatingDatesInMonth, type ISODate } from "./dates";
import { paydaysInMonth } from "./paydays";
import { fixedMonthlyNeed, reservePerPaycheck } from "./reserve";
import type { EngineInput } from "./types";

export interface BasePaycheck {
  date: ISODate;
  scheduleId: string;
  amountCents: number; // P
  reserveCents: number; // R (+ carried shortfall), never more than P
  essentialsCents: number; // part of the reserve, handed to the Essentials channel
  yearlyCents: number; // part of the reserve, moved to yearly bills' set-asides
  remainderCents: number; // X = P − reserve, split in Step 5
  shortfallCents: number; // reserve this paycheck couldn't cover (carried to the next one)
}

export interface PoolDebit {
  date: ISODate;
  name: string;
  amountCents: number;
}

export interface TopUp {
  paycheckDate: ISODate;
  scheduleId: string;
  amountCents: number;
  billName: string;
  billDate: ISODate;
}

export interface DryWarning {
  date: ISODate;
  billName: string;
  shortCents: number;
}

export interface PoolResult {
  timeline: { date: ISODate; balanceCents: number }[]; // balance at the end of each day with activity
  lowest: { date: ISODate | null; balanceCents: number };
  endCents: number;
  topUps: TopUp[];
  dryWarnings: DryWarning[];
}

/** Bills and debt minimums paid from the pool this month, in date order. */
export function poolDebitsInMonth(input: EngineInput): PoolDebit[] {
  const { year, month } = input.month;
  const out: PoolDebit[] = [];
  for (const bill of input.bills) {
    if (bill.frequency === "monthly") {
      out.push({ date: clampDay(year, month, bill.dueDay ?? 1), name: bill.name, amountCents: bill.amountCents });
    } else if (bill.frequency === "weekly" || bill.frequency === "biweekly") {
      if (!bill.anchorDate) throw new Error(`Bill "${bill.name}" needs anchorDate`);
      const step = bill.frequency === "weekly" ? 7 : 14;
      for (const date of repeatingDatesInMonth(bill.anchorDate, step, input.month)) {
        out.push({ date, name: bill.name, amountCents: bill.amountCents });
      }
    }
    // yearly: paid from its own set-aside, not the pool.
  }
  for (const debt of input.debts) {
    if (debt.balanceCents > 0) {
      out.push({ date: clampDay(year, month, debt.dueDay), name: debt.name, amountCents: debt.minPaymentCents });
    }
  }
  return out.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}

/**
 * The month's base paychecks with their reserve (Step 3), including the
 * Step 5 shortfall rule: if P < reserve, the paycheck gives all of P and
 * the rest is added to the same schedule's next base paycheck.
 */
export function planBasePaychecks(input: EngineInput): BasePaycheck[] {
  const need = fixedMonthlyNeed(input);
  const reserves = reservePerPaycheck(need.totalCents, input.paySchedules);

  const base = input.paySchedules
    .flatMap((s) => paydaysInMonth(s, input.month, input.paycheckOverrides))
    .filter((p) => p.kind === "base")
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.scheduleId < b.scheduleId ? -1 : 1));

  // Essentials and yearly set-asides are spread evenly over all base paychecks.
  const essentials = splitEvenly(need.essentialsCents, base.length);
  const yearly = splitEvenly(need.yearlySetAsideCents, base.length);

  const carried: Record<string, number> = {};
  return base.map((p, i) => {
    const wanted = (reserves[p.scheduleId] ?? 0) + (carried[p.scheduleId] ?? 0);
    const reserveCents = Math.min(wanted, p.amountCents);
    const shortfallCents = wanted - reserveCents;
    carried[p.scheduleId] = shortfallCents;
    return {
      date: p.date,
      scheduleId: p.scheduleId,
      amountCents: p.amountCents,
      reserveCents,
      essentialsCents: essentials[i],
      yearlyCents: yearly[i],
      remainderCents: p.amountCents - reserveCents,
      shortfallCents,
    };
  });
}

/**
 * Simulate the pool through the month. Within a day, paychecks are credited
 * before bills are paid. With `fixGaps` (default), a bill that would take the
 * pool below 0 is covered by moving money from the latest base paycheck on or
 * before that day (from its remainder); anything still missing is a dry-channel
 * warning, and that bill is left short (the pool goes back to 0, not below).
 */
export function simulatePool(
  startCents: number,
  paychecks: BasePaycheck[],
  debits: PoolDebit[],
  { fixGaps = true }: { fixGaps?: boolean } = {},
): PoolResult {
  const days = [...new Set([...paychecks.map((p) => p.date), ...debits.map((d) => d.date)])].sort();
  const capacity = paychecks.map((p) => p.remainderCents);
  const result: PoolResult = {
    timeline: [],
    lowest: { date: null, balanceCents: startCents },
    endCents: startCents,
    topUps: [],
    dryWarnings: [],
  };

  let pool = startCents;
  for (const day of days) {
    for (const p of paychecks) {
      if (p.date === day) pool += p.reserveCents - p.essentialsCents - p.yearlyCents;
    }
    for (const bill of debits) {
      if (bill.date !== day) continue;
      pool -= bill.amountCents;
      if (pool >= 0 || !fixGaps) continue;

      let gap = -pool;
      // Latest base paycheck on or before the bill's date.
      let idx = -1;
      for (let i = 0; i < paychecks.length; i++) if (paychecks[i].date <= day) idx = i;
      if (idx >= 0 && capacity[idx] > 0) {
        const take = Math.min(gap, capacity[idx]);
        capacity[idx] -= take;
        pool += take;
        gap -= take;
        result.topUps.push({
          paycheckDate: paychecks[idx].date,
          scheduleId: paychecks[idx].scheduleId,
          amountCents: take,
          billName: bill.name,
          billDate: day,
        });
      }
      if (gap > 0) {
        result.dryWarnings.push({ date: day, billName: bill.name, shortCents: gap });
        pool = 0;
      }
    }
    result.timeline.push({ date: day, balanceCents: pool });
    if (result.lowest.date === null || pool < result.lowest.balanceCents) {
      result.lowest = { date: day, balanceCents: pool };
    }
  }
  result.endCents = pool;
  return result;
}

/** Smallest starting pool that keeps the pool ≥ 0 all month (docs/03). */
export function requiredPoolStart(input: EngineInput): number {
  const r = simulatePool(0, planBasePaychecks(input), poolDebitsInMonth(input), { fixGaps: false });
  return Math.max(0, -r.lowest.balanceCents);
}
