// Step 5 (docs/03): split a base paycheck's remainder X, plus helpers to
// route extra debt and savings to specific debts and goals.
// The remainder split rounds DOWN; leftover cents go to savings.
import { mulDivFloor } from "../money";

export interface Split {
  funCents: number;
  pondCents: number;
  extraDebtCents: number;
  savingsCents: number;
}

/**
 * fun = floor(20% of X); the rest fills the pond; what's left splits
 * 5/8 extra debt, 3/8 savings (= 50% / 30% of X once the pond is full).
 * No debts → everything after fun and pond goes to savings.
 */
export function splitRemainder(
  remainderCents: number,
  { pondRoomCents, hasDebt }: { pondRoomCents: number; hasDebt: boolean },
): Split {
  const x = Math.max(0, remainderCents);
  const funCents = mulDivFloor(x, 20, 100);
  let y = x - funCents;
  const pondCents = Math.min(y, Math.max(0, pondRoomCents));
  y -= pondCents;
  const extraDebtCents = hasDebt ? mulDivFloor(y, 5, 8) : 0;
  return { funCents, pondCents, extraDebtCents, savingsCents: y - extraDebtCents };
}

/**
 * Step 4 timing-gap top-up: take `amountCents` out of a paycheck's split in
 * the order fun → savings → extra debt → pond. Never below 0.
 */
export function takeTopUp(split: Split, amountCents: number): { split: Split; takenCents: number } {
  const out = { ...split };
  let left = amountCents;
  for (const key of ["funCents", "savingsCents", "extraDebtCents", "pondCents"] as const) {
    const take = Math.min(left, out[key]);
    out[key] -= take;
    left -= take;
  }
  return { split: out, takenCents: amountCents - left };
}

export interface DebtRoom {
  id: string;
  roomCents: number; // how much more this debt can take this month
  rank: number;
}

/** Extra debt goes to rank 1; anything past a debt's balance flows to the next rank, then out. */
export function routeExtraDebt(
  amountCents: number,
  debts: DebtRoom[],
): { payments: { debtId: string; cents: number }[]; overflowCents: number } {
  let left = amountCents;
  const payments: { debtId: string; cents: number }[] = [];
  for (const d of [...debts].sort((a, b) => a.rank - b.rank)) {
    if (left <= 0) break;
    const cents = Math.min(left, Math.max(0, d.roomCents));
    if (cents > 0) payments.push({ debtId: d.id, cents });
    left -= cents;
  }
  return { payments, overflowCents: left };
}

export interface GoalRoom {
  id: string;
  targetCents: number | null; // null = the default "General savings" goal
  savedCents: number;
  rank: number;
}

/**
 * Savings fill goals with a target in rank order; the default goal
 * (no target, always last) catches the rest. If there's no default goal,
 * the rest is returned with goalId null.
 */
export function routeSavings(
  amountCents: number,
  goals: GoalRoom[],
): { goalId: string | null; cents: number }[] {
  let left = amountCents;
  const out: { goalId: string | null; cents: number }[] = [];
  const targeted = goals.filter((g) => g.targetCents !== null).sort((a, b) => a.rank - b.rank);
  for (const g of targeted) {
    if (left <= 0) break;
    const cents = Math.min(left, Math.max(0, (g.targetCents ?? 0) - g.savedCents));
    if (cents > 0) out.push({ goalId: g.id, cents });
    left -= cents;
  }
  if (left > 0) {
    const fallback = goals.find((g) => g.targetCents === null);
    out.push({ goalId: fallback ? fallback.id : null, cents: left });
  }
  return out;
}
