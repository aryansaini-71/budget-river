import { describe, expect, it } from "vitest";
import { poolDebitsInMonth } from "../cashflow";
import { nextMonthInput, planMonth } from "../index";
import { monthlyDebtBudgets } from "../projections";
import type { EngineInput } from "../types";
import { workedExample } from "./fixtures";

const pondFull = { balanceCents: 100000, targetCents: 100000 };
const yearlyBill = { id: "car-ins", name: "Car insurance", amountCents: 120000, frequency: "yearly" as const, dueDay: 15, dueMonth: 3, setAsideCents: 0 };

describe("review fix 1 — yearly set-asides carry month to month", () => {
  it("$1,200 due March from $0: Jan/Feb/Mar set aside 40000 each, April starts at 0 and sets aside 10000", () => {
    let input: EngineInput = workedExample({ pond: pondFull, bills: [...workedExample().bills, yearlyBill] });
    const setAside: number[] = [];
    const startOfMonth: number[] = [];
    for (let k = 0; k < 4; k++) {
      const plan = planMonth(input);
      startOfMonth.push(input.bills.find((b) => b.id === "car-ins")!.setAsideCents ?? 0);
      setAside.push(
        plan.paychecks.flatMap((p) => p.yearlyTo).filter((y) => y.billId === "car-ins").reduce((s, y) => s + y.cents, 0),
      );
      input = nextMonthInput(input, plan);
    }
    expect(setAside).toEqual([40000, 40000, 40000, 10000]);
    expect(startOfMonth).toEqual([0, 40000, 80000, 0]);
  });

  it("yearlyTo adds up to each paycheck's yearlyCents", () => {
    const plan = planMonth(workedExample({ bills: [...workedExample().bills, yearlyBill] }));
    for (const p of plan.paychecks) expect(p.yearlyTo.reduce((s, y) => s + y.cents, 0)).toBe(p.yearlyCents);
  });

  it("projections: a yearly bill only costs its set-aside (Jan and Feb budgets drop by the same amount; April by less)", () => {
    const without = monthlyDebtBudgets(workedExample({ pond: pondFull }), 4);
    const withBill = monthlyDebtBudgets(workedExample({ pond: pondFull, bills: [...workedExample().bills, yearlyBill] }), 4);
    const drop = without.map((b, i) => b - withBill[i]);
    expect(drop[0]).toBeGreaterThan(0);
    expect(drop[1]).toBe(drop[0]); // 40000 both months (not 60000 in Feb)
    expect(drop[2]).toBeLessThanOrEqual(drop[0]); // March: 40000 over 4 Fridays (bug: all 120000)
    expect(drop[3]).toBeLessThan(drop[0]); // April: 10000
  });
});

describe("review fix 2 — final minimum payment", () => {
  it("Visa with $20 balance: pool debit is $20 + interest, not $90", () => {
    const input = workedExample();
    input.debts.find((d) => d.id === "visa")!.balanceCents = 2000;
    // interest = ceil(2000 × 2099 / 120000) = 35
    expect(poolDebitsInMonth(input).find((d) => d.name === "Visa")!.amountCents).toBe(2035);
  });

  it("no extra debt room left for it, and it's paid off next month", () => {
    const input = workedExample({ pond: pondFull });
    input.debts.find((d) => d.id === "visa")!.balanceCents = 2000;
    const plan = planMonth(input);
    expect(plan.paychecks[0].debtPayments).toEqual([{ debtId: "car", cents: 8412 }]);
    expect(nextMonthInput(input, plan).debts.find((d) => d.id === "visa")!.balanceCents).toBe(0);
  });
});

describe("review fix 3 — only the part of a minimum actually paid", () => {
  it("Visa minimum goes unpaid → balance only grows by interest", () => {
    // Only Visa, due on the 30th; every base paycheck is $0, so the pool can't pay it.
    const input = workedExample({
      bills: [],
      essentials: [],
      debts: [workedExample().debts.find((d) => d.id === "visa")!],
      poolStartCents: 0,
      poolTargetCents: 0,
      bonusRule: "savings",
      paycheckOverrides: ["2027-01-01", "2027-01-08", "2027-01-15", "2027-01-22"].map((date) => ({
        date,
        scheduleId: "job",
        amountCents: 0,
      })),
    });
    input.debts[0].dueDay = 30;
    const plan = planMonth(input);
    expect(plan.unpaidCarryOut).toEqual([{ billName: "Visa", cents: 9000, date: "2027-01-30" }]);
    expect(nextMonthInput(input, plan).debts[0].balanceCents).toBe(250000 + 4373);
  });
});
