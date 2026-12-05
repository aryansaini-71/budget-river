// The money engine's entry point: plan one month (docs/03, Steps 1–5 and 7).
// Pure: no React, no database, no clock. Same input → same output.
//
// Debt projections and impactOf live in ./projections.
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
  minimumDueCents,
  monthlyInterestCents,
  rolloverPayments,
  type RolloverPayment,
} from "./debts";
import { paydaysInMonth } from "./paydays";
import { billMonthlyCents, fixedMonthlyNeed, reservePerPaycheck, type FixedNeed } from "./reserve";
import type { AllocationOverride, EngineInput, UnpaidBill } from "./types";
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
  | { kind: "essentialsShort"; shortCents: number } // "Essentials short $X this week"
  | { kind: "overrideCapped"; channel: AllocationOverride["channel"]; wantedCents: number; appliedCents: number; note?: string };

export type MonthWarning =
  | { kind: "poolShort"; shortCents: number } // "Your bills pool is $X short for this month's early bills."
  | { kind: "poolBuilding"; toGoCents: number }; // "Building your bills pool: $X to go"

export interface PaycheckPlan {
  date: ISODate; // the day the plan credits it (inside the month)
  paidDate: ISODate; // when the money arrives: differs after a weekend move or "Paid on a different day?"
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
  yearlyTo: { billId: string; cents: number }[]; // which yearly bills' set-asides it goes to
  remainderCents: number; // X before any top-up
  debtPayments: { debtId: string; cents: number }[]; // where extraDebt goes
  savingsTo: { goalId: string | null; cents: number }[]; // where savings go
  overrides: AllocationOverride[]; // the user's overrides on this paycheck (with notes)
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
  unmatchedOverrides: AllocationOverride[]; // kept, but no paycheck on that date this month
}

type SplitKey = keyof Split;
const KEY: Record<Exclude<AllocationOverride["channel"], "reserve">, SplitKey> = {
  fun: "funCents",
  pond: "pondCents",
  extraDebt: "extraDebtCents",
  savings: "savingsCents",
};
const paycheckKey = (date: string, scheduleId: string) => `${date}|${scheduleId}`;

/** Take `cents` out of a split: `first` channel, then fun → savings → extra debt → pond. */
function takeFrom(split: Split, cents: number, first: SplitKey): Split {
  const out = { ...split };
  let left = cents;
  for (const k of [first, "funCents", "savingsCents", "extraDebtCents", "pondCents"] as const) {
    const t = Math.min(left, out[k]);
    out[k] -= t;
    left -= t;
  }
  return out;
}

/**
 * Plan one month (docs/03). Allocation overrides: a reserve override changes
 * how much the paycheck sends to the pool, so the month is planned once to see
 * what the absorbing channel holds, then again with the reserve change
 * (Step 4 re-runs: top-ups and dry-channel warnings follow from it).
 */
export function planMonth(input: EngineInput): MonthPlan {
  const reserveOverrides = input.allocationOverrides.filter((o) => o.channel === "reserve");
  if (reserveOverrides.length === 0) return planMonthCore(input, {});

  const first = planMonthCore({ ...input, allocationOverrides: [] }, {});
  const adjust: Record<string, number> = {};
  for (const o of reserveOverrides) {
    const p = first.paychecks.find((x) => x.kind === "base" && x.date === o.paycheckDate && x.scheduleId === o.scheduleId);
    if (!p) continue;
    const wanted = o.amountCents - p.reserveCents;
    adjust[paycheckKey(p.date, p.scheduleId)] = wanted > 0 ? Math.min(wanted, p[KEY[o.absorbFrom]]) : wanted;
  }
  return planMonthCore(input, adjust);
}

function planMonthCore(input: EngineInput, reserveAdjust: Record<string, number>): MonthPlan {
  const need = fixedMonthlyNeed(input);
  const reserveBySchedule = reservePerPaycheck(need.totalCents, input.paySchedules);
  const poolTargetCents = input.poolTargetCents ?? poolTarget(input);
  const debits = poolDebitsInMonth(input);
  // Pool build (Planner update 7): target − the month-end pool without a build.
  // Projected without timing-gap top-ups (a build paid from the start of the
  // month removes the need for them, so counting them would fall short) and
  // without the user's reserve overrides (so the build never undoes them;
  // next month's build makes up the difference).
  const projectedEndCents = simulatePool(input.poolStartCents, planBasePaychecks(input, 0), debits, {
    fixGaps: false,
    unpaidIn: input.unpaidCarryIn,
  }).endCents;
  const poolBuild = Math.max(0, poolTargetCents - projectedEndCents);
  const pool = simulatePool(input.poolStartCents, planBasePaychecks(input, poolBuild, reserveAdjust), debits, {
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
  // Yearly set-asides: each paycheck's yearlyCents fills the yearly bills' monthly amounts in order.
  const yearlyLeft = input.bills
    .filter((b) => b.frequency === "yearly")
    .map((b) => ({ billId: b.id, left: billMonthlyCents(b, input.month) }));
  const hasDebt = () => debtRoom.some((d) => d.roomCents > 0);

  const all = input.paySchedules
    .flatMap((s) => paydaysInMonth(s, input.month, input.paycheckOverrides))
    .filter((p) => inPlan(input, p.date))
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.scheduleId < b.scheduleId ? -1 : 1));

  const paychecks: PaycheckPlan[] = all.map((p) => {
    const warnings: PaycheckWarning[] = [];
    const mine = input.allocationOverrides.filter((o) => o.paycheckDate === p.date && o.scheduleId === p.scheduleId);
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
      remainderCents = b.remainderCents + b.reserveAdjustCents; // X before overrides and top-ups
      if (b.shortfallCents > 0) {
        const next = base.find((x) => x.scheduleId === p.scheduleId && x.date > p.date);
        warnings.push({ kind: "paycheckShortfall", shortCents: b.shortfallCents, carriedTo: next?.date ?? null });
      }
      if (remainderCents < LOW_REMAINDER_CENTS) warnings.push({ kind: "smallRemainder" });

      split = splitRemainder(remainderCents, { pondRoomCents: input.pond.targetCents - pondBalance, hasDebt: hasDebt() });
      // Reserve override: the change comes out of (or goes into) its absorbFrom channel.
      if (b.reserveAdjustCents !== 0) {
        const o = mine.filter((x) => x.channel === "reserve").at(-1)!;
        if (b.reserveAdjustCents > 0) split = takeFrom(split, b.reserveAdjustCents, KEY[o.absorbFrom]);
        else split = { ...split, [KEY[o.absorbFrom]]: split[KEY[o.absorbFrom]] - b.reserveAdjustCents };
      }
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

    const yearlyTo: { billId: string; cents: number }[] = [];
    let yearlyLeftToGive = yearlyCents;
    for (const y of yearlyLeft) {
      const cents = Math.min(y.left, yearlyLeftToGive);
      if (cents <= 0) continue;
      yearlyTo.push({ billId: y.billId, cents });
      y.left -= cents;
      yearlyLeftToGive -= cents;
    }

    // The user's overrides on fun / pond / extra debt / savings, in the order stored.
    for (const o of mine) {
      if (o.channel === "reserve") {
        if (reserveCents !== o.amountCents) {
          warnings.push({ kind: "overrideCapped", channel: "reserve", wantedCents: o.amountCents, appliedCents: reserveCents, note: o.note });
        }
        continue;
      }
      const c = KEY[o.channel];
      const a = KEY[o.absorbFrom];
      if (c === a) continue;
      const diff = o.amountCents - split[c];
      if (diff >= 0) {
        const take = Math.min(diff, split[a]);
        split = { ...split, [c]: split[c] + take, [a]: split[a] - take };
        if (take < diff) {
          warnings.push({ kind: "overrideCapped", channel: o.channel, wantedCents: o.amountCents, appliedCents: split[c], note: o.note });
        }
      } else {
        split = { ...split, [c]: o.amountCents, [a]: split[a] - diff };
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
      paidDate: p.paidDate,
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
      yearlyTo,
      remainderCents,
      debtPayments: routed.payments,
      savingsTo,
      overrides: mine,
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
    unmatchedOverrides: input.allocationOverrides.filter(
      (o) => !paychecks.some((p) => p.date === o.paycheckDate && p.scheduleId === o.scheduleId),
    ),
  };
}

/**
 * Next month's input from this month's plan: the pool starts where this month
 * ended (the stored pool target is kept), the pond keeps its balance, and unpaid bills carry in. A Step 5
 * reserve shortfall does NOT carry over (Planner update 4): the lower pool
 * balance already carries its effect.
 * Debts: balance + one month's interest − the minimum actually paid (if due in
 * the plan, minus any part still unpaid at month end) − extra payments −
 * rollover received, never below 0. Goals get their savings. Yearly bills get
 * this month's set-asides; after the due month they start again from 0 (the
 * bill was paid from the set-aside).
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
      const unpaid = plan.unpaidCarryOut
        .filter((u) => u.billName === d.name && u.date === dueDate)
        .reduce((sum, u) => sum + u.cents, 0);
      const minimumPaid = inPlan(input, dueDate) ? Math.max(0, minimumDueCents(d) - unpaid) : 0;
      const extra = plan.paychecks
        .flatMap((p) => p.debtPayments)
        .filter((x) => x.debtId === d.id)
        .reduce((sum, x) => sum + x.cents, 0);
      const rollover = plan.rolloverPayments.filter((r) => r.debtId === d.id).reduce((sum, r) => sum + r.cents, 0);
      const balanceCents = Math.max(0, d.balanceCents + monthlyInterestCents(d) - minimumPaid - extra - rollover);
      return { ...d, balanceCents };
    }),
    bills: input.bills.map((b) => {
      if (b.frequency !== "yearly") return { ...b };
      if (b.dueMonth === input.month.month) return { ...b, setAsideCents: 0 };
      const added = plan.paychecks
        .flatMap((p) => p.yearlyTo)
        .filter((y) => y.billId === b.id)
        .reduce((sum, y) => sum + y.cents, 0);
      return { ...b, setAsideCents: (b.setAsideCents ?? 0) + added };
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
