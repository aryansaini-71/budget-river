import { describe, expect, it } from "vitest";
import { compareStrategies, impactOf, monthlyDebtBudgets, projectDebts } from "../projections";
import type { Debt } from "../types";
import { workedExample } from "./fixtures";

const pondFull = { balanceCents: 100000, targetCents: 100000 };
const debt = (o: Partial<Debt>): Debt => ({
  id: "d",
  name: "Debt",
  balanceCents: 10000,
  aprBps: 1200,
  minPaymentCents: 5000,
  dueDay: 10,
  rank: 1,
  ...o,
});

describe("debt budget per month (real paycheck calendar)", () => {
  it("worked example, pond full: Jan 4 × 8412 + bonus 70000; Feb 4 × 8412 (4 Fridays)", () => {
    const b = monthlyDebtBudgets(workedExample({ pond: pondFull }), 3);
    expect(b.slice(0, 2)).toEqual([4 * 8412 + 70000, 4 * 8412]);
  });

  it("pond filling in January: only the bonus wave goes to debt", () => {
    expect(monthlyDebtBudgets(workedExample(), 1)).toEqual([70000]);
  });
});

describe("projectDebts — monthly simulation (docs/03)", () => {
  it("by hand: 100.00 at 12% APR, 50.00 minimum, no extra → paid in month 3, 1.53 interest", () => {
    // Jan: +100 → 10100 − 5000 = 5100 · Feb: +51 → 5151 − 5000 = 151 · Mar: +ceil(1.51) = 2 → 153 → paid.
    const input = workedExample({ debts: [debt({})] });
    const p = projectDebts(input, { budgets: [0] });
    expect(p.debts[0]).toMatchObject({ debtId: "d", payoffMonth: { year: 2027, month: 3 }, interestCents: 153, growing: false });
    expect(p.totalInterestCents).toBe(153);
    // The last payment needs 153 of March's 5000 debt money → early in March.
    expect(p.debtFreeDate).toBe("2027-03-01");
  });

  it("a paid-off debt's minimum rolls over to the next debt", () => {
    const input = workedExample({
      debts: [
        debt({ id: "a", balanceCents: 5000, aprBps: 0, minPaymentCents: 5000, rank: 1 }),
        debt({ id: "b", balanceCents: 20000, aprBps: 0, minPaymentCents: 5000, rank: 2 }),
      ],
    });
    // Jan: a paid (5000), b 15000 · Feb: b gets its 5000 + a's 5000 → 5000 · Mar: paid.
    const p = projectDebts(input, { budgets: [0] });
    expect(p.debts.map((d) => d.payoffMonth)).toEqual([
      { year: 2027, month: 1 },
      { year: 2027, month: 3 },
    ]);
  });

  it("'This debt is growing': minimum ≤ interest is flagged; with no extra it never ends (600-month cap)", () => {
    const input = workedExample({ debts: [debt({ balanceCents: 1000000, aprBps: 2400, minPaymentCents: 15000 })] });
    const p = projectDebts(input, { budgets: [0] });
    expect(p.debts[0]).toMatchObject({ growing: true, payoffMonth: null });
    expect(p.debtFreeDate).toBeNull();
    expect(p.months).toBe(600);
  });

  it("orders: ranked (user's), snowball (smallest balance), avalanche (highest APR)", () => {
    const input = workedExample({ pond: pondFull });
    input.debts.find((d) => d.id === "car")!.rank = 0; // user ranks the car loan first
    const s = compareStrategies(input);
    expect(s.ranked.order).toEqual(["car", "visa"]);
    expect(s.snowball.order).toEqual(["visa", "car"]);
    expect(s.avalanche.order).toEqual(["visa", "car"]);
    expect(s.avalanche.totalInterestCents).toBeLessThan(s.ranked.totalInterestCents);
    expect(s.avalanche.debtFreeDate).not.toBeNull();
  });

  it("worked example: every debt is paid off and the projection is deterministic", () => {
    const input = workedExample({ pond: pondFull });
    const a = projectDebts(input);
    expect(a.debts.every((d) => d.payoffMonth !== null && !d.growing)).toBe(true);
    expect(projectDebts(input)).toEqual(a);
  });
});

describe("impactOf — 'Skip this $40 → debt-free N days sooner'", () => {
  const input = workedExample({ pond: pondFull });

  it("$0 changes nothing", () => {
    expect(impactOf(input, 0)).toEqual({ daysSooner: 0, interestSavedCents: 0 });
  });

  it("$40 to #1 today saves interest and never makes it later; more money helps at least as much", () => {
    const small = impactOf(input, 4000);
    const big = impactOf(input, 400000);
    expect(small.interestSavedCents).toBeGreaterThan(0);
    expect(small.daysSooner).toBeGreaterThanOrEqual(0);
    expect(big.daysSooner).toBeGreaterThan(small.daysSooner!);
    expect(big.interestSavedCents).toBeGreaterThan(small.interestSavedCents);
  });
});
