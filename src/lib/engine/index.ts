// The money engine's entry point: plan one month (docs/03, Steps 1–5 and 7).
// Pure: no React, no database, no clock. Same input → same output.
//
// Not built yet (later M1 sessions): allocation overrides, debt projections
// and impactOf.
import {
  inPlan,
  planBasePaychecks,
  poolDebitsInMonth,
  poolTarget,
  requiredPoolStart,
  setupFrom,
  simulatePool,
  type PoolResult,
} from "./cashflow";
import { clampDay, nextMonth, type ISODate, type YearMonth } from "./dates";
import {
  activeDebts,
  debtRoomCents,
  monthlyInterestCents,
  rolloverPayments,
  type RolloverPayment,
} from "./debts";
import { paydaysInMonth } from "./paydays";
import { fixedMonthlyNeed, reservePerPaycheck, type FixedNeed } from "./reserve";
import type { EngineInput, UnpaidBill } from "./types";
import { routeExtraDebt, routeSavings, splitRemainder, takeTopUp, type Split } from "./waterfall";

export type { EngineInput, UnpaidBill } from "./types";
export { poolTarget } from "./cashflow";

/** Below this remainder per base paycheck, the split still runs but the user is warned. */
export const LOW_REMAINDER_CENTS = 5000;

export type PaycheckWarning =
  | { kind: "funPaused"; billName: string; billDate: ISODate; topUpCents: number }
  | { kind: "paycheckShortfall"; shortCents: number; carriedTo: ISODate | null }
  | { kind: "smallRemainder" }
  | { kind: "catchingUp"; billName: string; cents: number } // "Catching up $X for <bill>"
  | { kind: "essentialsShort"; shortCents: number }; // "Essentials short $X this week"

export type MonthWarning =
  | { kind: "poolShort"; shortCents: number } // "Your bills pool is $X short for this month's early bills."
  | { kind: "poolBuilding"; toGoCents: number }; // "Building your bills pool: $X to go"

export interface PaycheckPlan {
  date: ISODate;
  scheduleId: string;
  kind: "base" | "bonus";
  amountCents: number; // P
  // Channels — these always add up to amountCents exactly:
  reserveCents: number; // bills reserve (includes catch-up, essentials + yearly set-asides)
  topUpCents: number; // extra to the pool for a timing gap
  funCents: number;
  pondCents: number;
  extraDebtCents: number;
  savingsCents: number;
  // Details:
  catchUpCents: number; // part of reserve: pays bills the pool couldn't
  poolBuildCents: number; // part of reserve: builds the pool toward poolTarget
  essentialsCents: number; // part of reserve
  yearlyCents: number; // part of reserve
  remainderCents: number; // X before any top-up
  debtPayments: { debtId: string; cents: number }[]; // where extraDebt goes
  savingsTo: { goalId: string | null; cents: number }[]; // where savings go
  warnings: PaycheckWarning[];
}

export interface MonthPlan {
  month: YearMonth;
  setupMonth: boolean; // planned from planFromDate, not the 1st ("Setup month" in the UI)
  noBasePaychecksLeft: boolean; // "Your plan starts on <next month 1st>"
  need: FixedNeed; // F and its parts
  reserveBySchedule: Record<string, number>; // R per base paycheck
  requiredPoolStartCents: number;
  poolTargetCents: number;
  monthWarnings: MonthWarning[];
  pool: PoolResult;
  rolloverPayments: RolloverPayment[]; // Step 6: paid-off debts' minimums → current #1
  paychecks: PaycheckPlan[];
  pondEndCents: number;
  unpaidCarryOut: UnpaidBill[]; // pass as next month's `unpaidCarryIn`
}

export function planMonth(input: EngineInput): MonthPlan {
  const need = fixedMonthlyNeed(input);
  const reserveBySchedule = reservePerPaycheck(need.totalCents, input.paySchedules);
  const poolTargetCents = input.poolTargetCents ?? poolTarget(input);
  const poolBuild = Math.max(0, poolTargetCents - input.poolStartCents);
  const pool = simulatePool(input.poolStartCents, planBasePaychecks(input, poolBuild), poolDebitsInMonth(input), {
    unpaidIn: input.unpaidCarryIn,
  });
  const base = pool.paychecks; // funded, with catch-ups

  // Running state through the month.
  let pondBalance = input.pond.balanceCents;
  const rollovers = rolloverPayments(input, (d) => inPlan(input, d));
  const debtRoom = activeDebts(input).map((d) => ({
    id: d.id,
    rank: d.rank,
    roomCents:
      debtRoomCents(d) - rollovers.filter((r) => r.debtId === d.id).reduce((sum, r) => sum + r.cents, 0),
  }));
  const goals = input.savingsGoals.map((g) => ({ ...g }));
  const hasDebt = () => debtRoom.some((d) => d.roomCents > 0);

  const all = input.paySchedules
    .flatMap((s) => paydaysInMonth(s, input.month, input.paycheckOverrides))
    .filter((p) => inPlan(input, p.date))
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.scheduleId < b.scheduleId ? -1 : 1));

  const paychecks: PaycheckPlan[] = all.map((p) => {
    const warnings: PaycheckWarning[] = [];
    let reserveCents = 0;
    let catchUpCents = 0;
    let poolBuildCents = 0;
    let essentialsCents = 0;
    let yearlyCents = 0;
    let topUpCents = 0;
    let remainderCents: number;
    let split: Split;

    if (p.kind === "base") {
      const b = base.find((x) => x.date === p.date && x.scheduleId === p.scheduleId)!;
      reserveCents = b.reserveCents;
      catchUpCents = b.catchUpCents;
      poolBuildCents = b.poolBuildCents;
      for (const c of b.catchUps) warnings.push({ kind: "catchingUp", billName: c.billName, cents: c.cents });
      if (b.essentialsCents < b.essentialsPlannedCents) {
        warnings.push({ kind: "essentialsShort", shortCents: b.essentialsPlannedCents - b.essentialsCents });
      }
      essentialsCents = b.essentialsCents;
      yearlyCents = b.yearlyCents;
      remainderCents = b.remainderCents;
      if (b.shortfallCents > 0) {
        const next = base.find((x) => x.scheduleId === p.scheduleId && x.date > p.date);
        warnings.push({ kind: "paycheckShortfall", shortCents: b.shortfallCents, carriedTo: next?.date ?? null });
      }
      if (remainderCents < LOW_REMAINDER_CENTS) warnings.push({ kind: "smallRemainder" });

      split = splitRemainder(remainderCents, { pondRoomCents: input.pond.targetCents - pondBalance, hasDebt: hasDebt() });
      for (const t of pool.topUps.filter((t) => t.paycheckDate === p.date && t.scheduleId === p.scheduleId)) {
        const hadFun = split.funCents > 0;
        const r = takeTopUp(split, t.amountCents);
        split = r.split;
        topUpCents += r.takenCents;
        if (hadFun && split.funCents === 0) {
          warnings.push({ kind: "funPaused", billName: t.billName, billDate: t.billDate, topUpCents: t.amountCents });
        }
      }
    } else {
      // Step 7 — bonus wave.
      remainderCents = p.amountCents;
      if (input.bonusRule === "normal") {
        split = splitRemainder(p.amountCents, { pondRoomCents: input.pond.targetCents - pondBalance, hasDebt: hasDebt() });
      } else if (input.bonusRule === "debt" && hasDebt()) {
        split = { funCents: 0, pondCents: 0, extraDebtCents: p.amountCents, savingsCents: 0 };
      } else {
        split = { funCents: 0, pondCents: 0, extraDebtCents: 0, savingsCents: p.amountCents };
      }
    }

    // Extra debt → debts by rank; anything past every balance → savings.
    const routed = routeExtraDebt(split.extraDebtCents, debtRoom);
    for (const pay of routed.payments) debtRoom.find((d) => d.id === pay.debtId)!.roomCents -= pay.cents;
    const extraDebtCents = split.extraDebtCents - routed.overflowCents;
    const savingsCents = split.savingsCents + routed.overflowCents;

    const savingsTo = routeSavings(savingsCents, goals);
    for (const s of savingsTo) {
      const g = goals.find((x) => x.id === s.goalId);
      if (g) g.savedCents += s.cents;
    }
    pondBalance += split.pondCents;

    return {
      date: p.date,
      scheduleId: p.scheduleId,
      kind: p.kind,
      amountCents: p.amountCents,
      reserveCents,
      topUpCents,
      funCents: split.funCents,
      pondCents: split.pondCents,
      extraDebtCents,
      savingsCents,
      catchUpCents,
      poolBuildCents,
      essentialsCents,
      yearlyCents,
      remainderCents,
      debtPayments: routed.payments,
      savingsTo,
      warnings,
    };
  });

  const requiredPoolStartCents = requiredPoolStart(input);
  const monthWarnings: MonthWarning[] = [];
  if (input.poolStartCents < requiredPoolStartCents) {
    monthWarnings.push({ kind: "poolShort", shortCents: requiredPoolStartCents - input.poolStartCents });
  } else if (input.poolStartCents < poolTargetCents) {
    monthWarnings.push({ kind: "poolBuilding", toGoCents: poolTargetCents - input.poolStartCents });
  }

  return {
    month: input.month,
    setupMonth: setupFrom(input) !== null,
    noBasePaychecksLeft: !paychecks.some((p) => p.kind === "base"),
    need,
    reserveBySchedule,
    requiredPoolStartCents,
    poolTargetCents,
    monthWarnings,
    pool,
    rolloverPayments: rollovers,
    paychecks,
    pondEndCents: pondBalance,
    unpaidCarryOut: pool.unpaidCarryOut,
  };
}

/**
 * Next month's input from this month's plan: the pool starts where this month
 * ended (the stored pool target is kept), the pond keeps its balance, and unpaid bills carry in. A Step 5
 * reserve shortfall does NOT carry over (Planner update 4): the lower pool
 * balance already carries its effect.
 * Debts: balance + one month's interest − minimum (if due in the plan) −
 * extra payments − rollover received, never below 0. Goals get their savings.
 * (The app replaces these with real balances when it has them.)
 */
export function nextMonthInput(input: EngineInput, plan: MonthPlan): EngineInput {
  const rest: EngineInput = { ...input };
  delete rest.planFromDate; // next month is a full month
  return {
    ...rest,
    month: nextMonth(input.month),
    poolStartCents: plan.pool.endCents,
    pond: { ...input.pond, balanceCents: plan.pondEndCents },
    unpaidCarryIn: plan.unpaidCarryOut.map((u) => ({ ...u })),
    debts: input.debts.map((d) => {
      if (d.balanceCents <= 0) return { ...d };
      const dueDate = clampDay(input.month.year, input.month.month, d.dueDay);
      const minimumPaid = inPlan(input, dueDate) ? d.minPaymentCents : 0;
      const extra = plan.paychecks
        .flatMap((p) => p.debtPayments)
        .filter((x) => x.debtId === d.id)
        .reduce((sum, x) => sum + x.cents, 0);
      const rollover = plan.rolloverPayments.filter((r) => r.debtId === d.id).reduce((sum, r) => sum + r.cents, 0);
      const balanceCents = Math.max(0, d.balanceCents + monthlyInterestCents(d) - minimumPaid - extra - rollover);
      return { ...d, balanceCents };
    }),
    savingsGoals: input.savingsGoals.map((g) => ({
      ...g,
      savedCents:
        g.savedCents +
        plan.paychecks
          .flatMap((p) => p.savingsTo)
          .filter((x) => x.goalId === g.id)
          .reduce((sum, x) => sum + x.cents, 0),
    })),
  };
}
