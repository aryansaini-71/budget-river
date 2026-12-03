// Debt projections (docs/03): payoff month per debt, debt-free date, total
// interest, the snowball / avalanche comparison, and impactOf for
// "Skip this $40 → debt-free 3 days sooner". Pure, no clock: "today" is the
// plan month of the input.
import { ceilDiv } from "../money";
import { clampDay, daysInMonth, nextMonth, parseDate, type ISODate, type YearMonth } from "./dates";
import { monthlyInterestCents } from "./debts";
import { nextMonthInput, planMonth } from "./index";
import type { Debt, EngineInput } from "./types";

/** Cap on the simulation (docs/03). */
export const MAX_PROJECTION_MONTHS = 600;
/** Months planned on the real paycheck calendar before using their average. */
export const CALENDAR_MONTHS = 36;

export type DebtOrder = "ranked" | "snowball" | "avalanche";

export interface DebtProjection {
  debtId: string;
  payoffMonth: YearMonth | null; // null: not paid off within 600 months
  interestCents: number;
  growing: boolean; // "This debt is growing": minimum ≤ this month's interest
}

export interface Projection {
  order: string[]; // debt ids, in the order extra money goes to them
  debts: DebtProjection[];
  debtFreeDate: ISODate | null;
  totalInterestCents: number;
  months: number; // months simulated
}

/**
 * Extra money for debt per month: that month's planned extraDebt plus bonus
 * waves, from the real paycheck calendar. Months are chained (pond, pool and
 * goals carry forward) with the debts kept as they are today, so the result is
 * the plan's debt budget, not its payoff.
 */
export function monthlyDebtBudgets(input: EngineInput, months = CALENDAR_MONTHS): number[] {
  const out: number[] = [];
  let cur = input;
  for (let k = 0; k < months; k++) {
    const plan = planMonth(cur);
    out.push(plan.paychecks.reduce((s, p) => s + p.extraDebtCents, 0));
    cur = { ...nextMonthInput(cur, plan), debts: input.debts };
  }
  return out;
}

function sortDebts(debts: Debt[], order: DebtOrder): Debt[] {
  const byRank = (a: Debt, b: Debt) => a.rank - b.rank;
  const sorted = [...debts];
  if (order === "ranked") return sorted.sort(byRank);
  if (order === "snowball") return sorted.sort((a, b) => a.balanceCents - b.balanceCents || byRank(a, b));
  return sorted.sort((a, b) => b.aprBps - a.aprBps || byRank(a, b));
}

/**
 * Monthly simulation per debt: add interest (ceil), pay each minimum, then the
 * rest of the month's debt money (extra + minimums freed by paid-off debts =
 * rollover) goes to debts in order.
 *
 * Debt-free date: the payoff month, and the day within it in proportion to how
 * much of that month's debt money the last payment needed (so a one-time
 * payment shows up as days, not only whole months).
 */
export function projectDebts(
  input: EngineInput,
  opts: { order?: DebtOrder; oneTimeExtraCents?: number; budgets?: number[] } = {},
): Projection {
  const order = opts.order ?? "ranked";
  const budgets = opts.budgets ?? monthlyDebtBudgets(input);
  const average = budgets.length ? Math.floor(budgets.reduce((a, b) => a + b, 0) / budgets.length) : 0;
  const active = sortDebts(input.debts.filter((d) => d.balanceCents > 0), order);
  const minimums = input.debts.reduce((s, d) => s + d.minPaymentCents, 0);

  const balance = new Map(active.map((d) => [d.id, d.balanceCents]));
  const result = new Map<string, DebtProjection>(
    active.map((d) => [
      d.id,
      { debtId: d.id, payoffMonth: null, interestCents: 0, growing: d.minPaymentCents <= monthlyInterestCents(d) },
    ]),
  );

  let month = input.month;
  let months = 0;
  let debtFreeDate: ISODate | null = active.length === 0 ? clampDay(month.year, month.month, 1) : null;
  while (debtFreeDate === null && months < MAX_PROJECTION_MONTHS) {
    const money = minimums + (budgets[months] ?? average) + (months === 0 ? (opts.oneTimeExtraCents ?? 0) : 0);
    let left = money;
    const open = active.filter((d) => balance.get(d.id)! > 0);

    for (const d of open) {
      const interest = monthlyInterestCents({ balanceCents: balance.get(d.id)!, aprBps: d.aprBps });
      result.get(d.id)!.interestCents += interest;
      balance.set(d.id, balance.get(d.id)! + interest);
    }
    const pay = (d: Debt, cents: number) => {
      const paid = Math.min(cents, balance.get(d.id)!, left);
      balance.set(d.id, balance.get(d.id)! - paid);
      left -= paid;
    };
    for (const d of open) pay(d, d.minPaymentCents);
    for (const d of open) pay(d, left);

    for (const d of open) {
      if (balance.get(d.id)! === 0) result.get(d.id)!.payoffMonth = month;
    }
    months++;
    if (active.every((d) => balance.get(d.id)! === 0)) {
      const used = money - left;
      const dim = daysInMonth(month.year, month.month);
      const day = Math.max(1, money > 0 ? Math.min(dim, ceilDiv(dim * used, money)) : dim);
      debtFreeDate = clampDay(month.year, month.month, day);
    }
    month = nextMonth(month);
  }

  const debts = [...result.values()];
  return {
    order: active.map((d) => d.id),
    debts,
    debtFreeDate,
    totalInterestCents: debts.reduce((s, d) => s + d.interestCents, 0),
    months,
  };
}

/** The user's order vs snowball vs avalanche (onboarding comparison). */
export function compareStrategies(input: EngineInput): Record<DebtOrder, Projection> {
  const budgets = monthlyDebtBudgets(input);
  return {
    ranked: projectDebts(input, { order: "ranked", budgets }),
    snowball: projectDebts(input, { order: "snowball", budgets }),
    avalanche: projectDebts(input, { order: "avalanche", budgets }),
  };
}

/**
 * Debt impact of a one-time extra payment of `amountCents` to #1 this month,
 * vs the baseline: days sooner debt-free and interest saved.
 * `daysSooner` is null when the baseline never ends (600-month cap).
 */
export function impactOf(
  input: EngineInput,
  amountCents: number,
): { daysSooner: number | null; interestSavedCents: number } {
  const budgets = monthlyDebtBudgets(input);
  const base = projectDebts(input, { budgets });
  const extra = projectDebts(input, { budgets, oneTimeExtraCents: amountCents });
  const daysSooner =
    base.debtFreeDate && extra.debtFreeDate ? parseDate(base.debtFreeDate) - parseDate(extra.debtFreeDate) : null;
  return { daysSooner, interestSavedCents: base.totalInterestCents - extra.totalInterestCents };
}
