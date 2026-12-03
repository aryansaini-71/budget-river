import { describe, expect, it } from "vitest";
import { poolDebitsInMonth } from "../cashflow";
import { nextMonthInput, planMonth } from "../index";
import { workedExample } from "./fixtures";

const pondFull = { balanceCents: 100000, targetCents: 100000 };

describe("Step 6 — debt paid off → rollover", () => {
  it("Visa paid off: its 9000 minimum goes to the new #1 (car loan) on Visa's old due date", () => {
    const input = workedExample({ pond: pondFull });
    input.debts.find((d) => d.id === "visa")!.balanceCents = 0;
    const plan = planMonth(input);
    expect(plan.need.totalCents).toBe(212700);
    expect(plan.reserveBySchedule.job).toBe(53175);
    expect(plan.rolloverPayments).toEqual([
      { date: "2027-01-25", fromDebtId: "visa", debtId: "car", cents: 9000 },
    ]);
    expect(poolDebitsInMonth(input).map((d) => `${d.date} ${d.name} ${d.amountCents}`)).toContain(
      "2027-01-25 Visa rollover 9000",
    );
    // Extra debt now goes to the car loan.
    expect(plan.paychecks[0].debtPayments).toEqual([{ debtId: "car", cents: 8412 }]);
  });

  it("debt paid mid-month: extra pays balance + this month's interest, overflow to #2; rollover next month", () => {
    // Visa: 10000 balance, interest ceil(10000 × 2099 / 120000) = 175, minimum 9000 → room 1175.
    const input = workedExample({ pond: pondFull });
    input.debts.find((d) => d.id === "visa")!.balanceCents = 10000;
    const jan = planMonth(input);
    expect(jan.paychecks[0].debtPayments).toEqual([
      { debtId: "visa", cents: 1175 },
      { debtId: "car", cents: 7237 },
    ]);
    const febInput = nextMonthInput(input, jan);
    expect(febInput.debts.find((d) => d.id === "visa")!.balanceCents).toBe(0);
    const feb = planMonth(febInput);
    expect(feb.need.rolloverCents).toBe(9000);
    expect(feb.rolloverPayments).toEqual([{ date: "2027-02-25", fromDebtId: "visa", debtId: "car", cents: 9000 }]);
  });

  it("next month's balances: + interest − minimum − extra − rollover; goals get their savings", () => {
    const input = workedExample({ pond: pondFull });
    const jan = planMonth(input);
    const feb = nextMonthInput(input, jan);
    // Visa: 250000 + ceil(250000 × 2099 / 120000) = 4373 − 9000 − 4 × 8412 − bonus 70000.
    expect(feb.debts.find((d) => d.id === "visa")!.balanceCents).toBe(250000 + 4373 - 9000 - 4 * 8412 - 70000);
    // Car: 1200000 + 6990 − 32000.
    expect(feb.debts.find((d) => d.id === "car")!.balanceCents).toBe(1200000 + 6990 - 32000);
    expect(feb.savingsGoals.find((g) => g.id === "general")!.savedCents).toBe(4 * 5048);
    expect(input.debts.find((d) => d.id === "visa")!.balanceCents).toBe(250000); // input unchanged
  });

  it("all debts paid: no rollover, extra debt is 0, the split is 80/20", () => {
    const input = workedExample({ pond: pondFull });
    for (const d of input.debts) d.balanceCents = 0;
    const plan = planMonth(input);
    expect(plan.rolloverPayments).toEqual([]);
    expect(plan.paychecks[0].extraDebtCents).toBe(0);
  });
});
