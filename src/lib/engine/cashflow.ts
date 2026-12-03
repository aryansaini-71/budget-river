// Step 4 (docs/03): the bills pool, day by day.
// Base paychecks pay into the pool; bills and debt minimums are paid out
// on their due dates. Yearly bills never touch the pool (own set-asides).
import { mulDivCeil, splitEvenly } from "../money";
import { clampDay, nextMonth, repeatingDatesInMonth, type ISODate, type YearMonth } from "./dates";
import { minimumDueCents, rolloverPayments } from "./debts";
import { BASE_COUNT, paydaysInMonth } from "./paydays";
import { fixedMonthlyNeed, reservePerPaycheck, splitByIncome } from "./reserve";
import type { EngineInput, UnpaidBill } from "./types";

export interface BasePaycheck {
  date: ISODate;
  scheduleId: string;
  amountCents: number; // P
  reserveDueCents: number; // R for this schedule, before any carries
  reserveCents: number; // catch-up + R (+ carried shortfall) + pool build, never more than P
  catchUpCents: number; // part of the reserve: pays bills the pool couldn't (first claim)
  catchUps: { billName: string; cents: number }[];
  poolBuildPlannedCents: number; // this paycheck's share of the month's pool build
  poolBuildCents: number; // part of the reserve: builds the pool toward poolTarget (≤ planned)
  essentialsPlannedCents: number; // this paycheck's share of essentials
  yearlyPlannedCents: number; // this paycheck's share of yearly set-asides
  essentialsCents: number; // part of the reserve, handed to the Essentials channel (≤ planned)
  yearlyCents: number; // part of the reserve, moved to yearly bills' set-asides (≤ planned)
  reserveAdjustPlannedCents: number; // reserve override: wanted change to the reserve (+/−)
  reserveAdjustCents: number; // applied change (part of reserveCents)
  remainderCents: number; // X = P − reserve, split in Step 5
  topUpCapacityCents: number; // how much a timing gap may take from this paycheck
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
  paychecks: BasePaycheck[]; // the base paychecks as funded (with catch-ups)
  unpaidCarryOut: UnpaidBill[]; // not caught up this month → next month's first base paycheck
}

/**
 * Setup month (docs/03): the date the plan starts from, if it falls inside the
 * plan month after the 1st. Otherwise null: a normal, full month.
 */
export function setupFrom(input: EngineInput): ISODate | null {
  const d = input.planFromDate;
  if (!d) return null;
  const ym = `${input.month.year}-${String(input.month.month).padStart(2, "0")}-`;
  return d.startsWith(ym) && d > `${ym}01` ? d : null;
}

/** Is this date part of the plan? (Setup month: only on or after the sign-up date.) */
export const inPlan = (input: EngineInput, date: ISODate) => {
  const from = setupFrom(input);
  return from === null || date >= from;
};

/** Bills, debt minimums and rollover payments paid from the pool this month, in date order. */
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
      out.push({ date: clampDay(year, month, debt.dueDay), name: debt.name, amountCents: minimumDueCents(debt) });
    }
  }
  // Step 6: one debit per paid-off debt, on its old due date.
  const byOld = new Map<string, PoolDebit>();
  for (const r of rolloverPayments(input)) {
    const old = input.debts.find((d) => d.id === r.fromDebtId)!;
    const debit = byOld.get(old.id) ?? { date: r.date, name: `${old.name} rollover`, amountCents: 0 };
    debit.amountCents += r.cents;
    byOld.set(old.id, debit);
  }
  out.push(...byOld.values());
  return out.filter((d) => inPlan(input, d.date)).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}

/**
 * Fund one base paycheck. Claims, in order:
 *  1. catch-up for unpaid bills (Planner update 3),
 *  2. the reserve R plus any shortfall carried from this schedule's last paycheck,
 *  3. the pool build toward poolTarget (Planner update 5; not carried if short),
 * and what's left is X. Essentials and yearly set-asides come out of the
 * reserve money actually received, so they never push the pool below 0.
 * Mutates `carry` (per-schedule shortfall) and `unpaid` (FIFO queue).
 */
function fundPaycheck(p: BasePaycheck, carry: Record<string, number>, unpaid: UnpaidBill[]): BasePaycheck {
  let left = p.amountCents;
  const catchUps: { billName: string; cents: number }[] = [];
  while (left > 0 && unpaid.length > 0) {
    const u = unpaid[0];
    const cents = Math.min(left, u.cents);
    catchUps.push({ billName: u.billName, cents });
    left -= cents;
    u.cents -= cents;
    if (u.cents === 0) unpaid.shift();
  }
  const catchUpCents = p.amountCents - left;

  const wanted = p.reserveDueCents + (carry[p.scheduleId] ?? 0);
  const reservePart = Math.min(wanted, left);
  const shortfallCents = wanted - reservePart;
  carry[p.scheduleId] = shortfallCents;

  const poolBuildCents = Math.min(p.poolBuildPlannedCents, left - reservePart);
  const essentialsCents = Math.min(p.essentialsPlannedCents, reservePart);
  const yearlyCents = Math.min(p.yearlyPlannedCents, reservePart - essentialsCents);

  // Reserve override: raise up to all of X; lower down to catch-up + essentials
  // + yearly (money that never enters the pool). Freed money is not top-up capacity.
  const x = left - reservePart - poolBuildCents;
  const reserveNow = catchUpCents + reservePart + poolBuildCents;
  const floor = catchUpCents + essentialsCents + yearlyCents;
  const reserveAdjustCents = Math.max(floor - reserveNow, Math.min(p.reserveAdjustPlannedCents, x));
  return {
    ...p,
    reserveCents: reserveNow + reserveAdjustCents,
    reserveAdjustCents,
    catchUpCents,
    catchUps,
    poolBuildCents,
    essentialsCents,
    yearlyCents,
    remainderCents: x - reserveAdjustCents,
    topUpCapacityCents: x - Math.max(0, reserveAdjustCents),
    shortfallCents,
  };
}

/** Money a funded base paycheck adds to the pool. */
const poolCredit = (p: BasePaycheck) => p.reserveCents - p.catchUpCents - p.essentialsCents - p.yearlyCents;

/**
 * The month's base paychecks with their reserve (Step 3), including the
 * Step 5 shortfall rule: if P < reserve, the paycheck gives all of P and
 * the rest is added to the same schedule's next base paycheck.
 * `poolBuildCents` (Planner update 5) is spread evenly over all the month's
 * base paychecks (each part rounded up, the last takes the rest).
 * (No unpaid bills yet: those are added by `simulatePool`.)
 */
export function planBasePaychecks(
  input: EngineInput,
  poolBuildCents = 0,
  reserveAdjust: Record<string, number> = {}, // key `${date}|${scheduleId}`
): BasePaycheck[] {
  const need = fixedMonthlyNeed(input);
  const reserves = reservePerPaycheck(need.totalCents, input.paySchedules);

  const base = input.paySchedules
    .flatMap((s) => paydaysInMonth(s, input.month, input.paycheckOverrides))
    .filter((p) => p.kind === "base" && inPlan(input, p.date))
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.scheduleId < b.scheduleId ? -1 : 1));

  // Essentials and yearly set-asides: each schedule's share by base income
  // (like R), split evenly over that schedule's base paychecks. In a setup
  // month only the remaining ones: share × remaining / baseCount (ceil).
  const essentialsShare = splitByIncome(need.essentialsCents, input.paySchedules);
  const yearlyShare = splitByIncome(need.yearlySetAsideCents, input.paySchedules);
  const parts: Record<string, { essentials: number[]; yearly: number[]; next: number }> = {};
  for (const s of input.paySchedules) {
    const count = base.filter((p) => p.scheduleId === s.id).length;
    const full = BASE_COUNT[s.frequency];
    parts[s.id] = {
      essentials: splitEvenly(mulDivCeil(essentialsShare[s.id] ?? 0, count, full), count),
      yearly: splitEvenly(mulDivCeil(yearlyShare[s.id] ?? 0, count, full), count),
      next: 0,
    };
  }

  const build = splitEvenly(poolBuildCents, base.length);
  const carry: Record<string, number> = {};
  return base.map((p, n) => {
    const part = parts[p.scheduleId];
    const i = part.next++;
    return fundPaycheck(
      {
        date: p.date,
        scheduleId: p.scheduleId,
        amountCents: p.amountCents,
        reserveDueCents: reserves[p.scheduleId] ?? 0,
        reserveCents: 0,
        catchUpCents: 0,
        catchUps: [],
        poolBuildPlannedCents: build[n],
        reserveAdjustPlannedCents: reserveAdjust[`${p.date}|${p.scheduleId}`] ?? 0,
        reserveAdjustCents: 0,
        topUpCapacityCents: 0,
        poolBuildCents: 0,
        essentialsPlannedCents: part.essentials[i] ?? 0,
        yearlyPlannedCents: part.yearly[i] ?? 0,
        essentialsCents: 0,
        yearlyCents: 0,
        remainderCents: 0,
        shortfallCents: 0,
      },
      carry,
      [],
    );
  });
}

/**
 * Simulate the pool through the month. Within a day, paychecks are credited
 * before bills are paid. With `fixGaps` (default), a bill that would take the
 * pool below 0 is covered by moving money from the latest base paycheck on or
 * before that day (from its remainder). Anything still missing is a dry-channel
 * warning: the pool stops at 0 and the unpaid amount becomes the first claim on
 * the next base paycheck(s), or carries out to next month (Planner update 3).
 */
export function simulatePool(
  startCents: number,
  planned: BasePaycheck[],
  debits: PoolDebit[],
  { fixGaps = true, unpaidIn = [] }: { fixGaps?: boolean; unpaidIn?: UnpaidBill[] } = {},
): PoolResult {
  const days = [...new Set([...planned.map((p) => p.date), ...debits.map((d) => d.date)])].sort();
  const unpaid: UnpaidBill[] = unpaidIn.map((u) => ({ ...u }));
  const carry: Record<string, number> = {};
  const funded: BasePaycheck[] = [];
  const capacity: number[] = [];
  const result: PoolResult = {
    timeline: [],
    lowest: { date: null, balanceCents: startCents },
    endCents: startCents,
    topUps: [],
    dryWarnings: [],
    paychecks: funded,
    unpaidCarryOut: unpaid,
  };

  let pool = startCents;
  for (const day of days) {
    for (const p of planned) {
      if (p.date !== day) continue;
      const f = fundPaycheck(p, carry, unpaid);
      funded.push(f);
      capacity.push(f.topUpCapacityCents);
      pool += poolCredit(f);
    }
    for (const bill of debits) {
      if (bill.date !== day) continue;
      pool -= bill.amountCents;
      if (pool >= 0 || !fixGaps) continue;

      let gap = -pool;
      // Latest base paycheck on or before the bill's date (already funded).
      const idx = funded.length - 1;
      if (idx >= 0 && capacity[idx] > 0) {
        const take = Math.min(gap, capacity[idx]);
        capacity[idx] -= take;
        pool += take;
        gap -= take;
        result.topUps.push({
          paycheckDate: funded[idx].date,
          scheduleId: funded[idx].scheduleId,
          amountCents: take,
          billName: bill.name,
          billDate: day,
        });
      }
      if (gap > 0) {
        result.dryWarnings.push({ date: day, billName: bill.name, shortCents: gap });
        unpaid.push({ billName: bill.name, cents: gap, date: day });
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
  const r = simulatePool(0, planBasePaychecks(input), poolDebitsInMonth(input), {
    fixGaps: false,
    unpaidIn: input.unpaidCarryIn,
  });
  return Math.max(0, -r.lowest.balanceCents);
}

/**
 * Pool target (Planner update 5): the highest `requiredPoolStart` over the
 * next 12 months (this month … +11), from pay schedules, bills, essentials
 * and debt minimums only. Yearly bills stay out (own set-asides); unpaid
 * bills and one-off paycheck overrides are ignored.
 */
export function poolTarget(input: EngineInput): number {
  let month: YearMonth = input.month;
  let max = 0;
  for (let k = 0; k < 12; k++) {
    const m = { ...input, month, paycheckOverrides: [], unpaidCarryIn: [] };
    if (k > 0) delete m.planFromDate; // later months are full months
    max = Math.max(max, requiredPoolStart(m));
    month = nextMonth(month);
  }
  return max;
}
