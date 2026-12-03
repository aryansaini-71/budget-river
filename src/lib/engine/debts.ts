// Debt helpers shared by Step 6 (rollover) and the debt projections (docs/03).
import { mulDivCeil } from "../money";
import { clampDay, type ISODate } from "./dates";
import type { Debt, EngineInput } from "./types";

/** One month of interest: ceil(balance × aprBps / 10000 / 12) (projects debt cost → rounds up). */
export function monthlyInterestCents(debt: Pick<Debt, "balanceCents" | "aprBps">): number {
  return mulDivCeil(Math.max(0, debt.balanceCents), debt.aprBps, 10000 * 12);
}

/** This month's minimum, never more than what's owed: min(minimum, balance + interest). */
export function minimumDueCents(debt: Debt): number {
  return Math.min(debt.minPaymentCents, Math.max(0, debt.balanceCents) + monthlyInterestCents(debt));
}

export const activeDebts = (input: EngineInput) => input.debts.filter((d) => d.balanceCents > 0);

/**
 * How much extra each active debt can still take this month: its balance plus
 * this month's interest, minus its own (final) minimum paid from the pool.
 */
export function debtRoomCents(debt: Debt): number {
  return Math.max(0, debt.balanceCents + monthlyInterestCents(debt) - minimumDueCents(debt));
}

export interface RolloverPayment {
  date: ISODate; // the paid-off debt's old due date
  fromDebtId: string; // the paid-off debt whose minimum rolls over
  debtId: string; // the debt that receives it
  cents: number;
}

/**
 * Step 6: while any debt remains, each paid-off debt's minimum is paid to the
 * current #1 debt on the old due date (overflowing down the ranks if #1 can't
 * take it all). Once every debt is paid, rollover ends.
 */
export function rolloverPayments(input: EngineInput, dateFilter: (d: ISODate) => boolean = () => true): RolloverPayment[] {
  const active = activeDebts(input).sort((a, b) => a.rank - b.rank);
  if (active.length === 0) return [];
  const room = new Map(active.map((d) => [d.id, debtRoomCents(d)]));
  const out: RolloverPayment[] = [];
  const paidOff = input.debts.filter((d) => d.balanceCents <= 0).sort((a, b) => a.rank - b.rank);
  for (const old of paidOff) {
    const date = clampDay(input.month.year, input.month.month, old.dueDay);
    if (!dateFilter(date)) continue;
    let left = old.minPaymentCents;
    for (const d of active) {
      if (left <= 0) break;
      const cents = Math.min(left, room.get(d.id)!);
      if (cents <= 0) continue;
      out.push({ date, fromDebtId: old.id, debtId: d.id, cents });
      room.set(d.id, room.get(d.id)! - cents);
      left -= cents;
    }
  }
  return out;
}
