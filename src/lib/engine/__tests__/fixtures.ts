import type { EngineInput } from "../types";

/** The worked example from docs/03: $700 weekly on Fridays, January 2027. */
export function workedExample(overrides: Partial<EngineInput> = {}): EngineInput {
  return {
    month: { year: 2027, month: 1 },
    paySchedules: [
      { id: "job", amountCents: 70000, frequency: "weekly", anchorDate: "2027-01-01" },
    ],
    paycheckOverrides: [],
    bills: [
      { id: "rent", name: "Rent", amountCents: 110000, frequency: "monthly", dueDay: 1 },
      { id: "netflix", name: "Netflix", amountCents: 1700, frequency: "monthly", dueDay: 10 },
      { id: "phone", name: "Phone", amountCents: 6000, frequency: "monthly", dueDay: 15 },
      { id: "insurance", name: "Insurance", amountCents: 14000, frequency: "monthly", dueDay: 20 },
    ],
    essentials: [{ id: "groceries", name: "Groceries", monthlyCents: 40000 }],
    debts: [
      // Balances/APRs aren't in the worked example; any positive values work.
      { id: "car", name: "Car loan", balanceCents: 1_200_000, aprBps: 699, minPaymentCents: 32000, dueDay: 5, rank: 2 },
      { id: "visa", name: "Visa", balanceCents: 250_000, aprBps: 2099, minPaymentCents: 9000, dueDay: 25, rank: 1 },
    ],
    pond: { balanceCents: 0, targetCents: 100000 },
    savingsGoals: [
      { id: "general", name: "General savings", targetCents: null, savedCents: 0, rank: 1 },
    ],
    poolStartCents: 142000, // = poolTarget (Planner update 6)
    bonusRule: "debt",
    allocationOverrides: [],
    ...overrides,
  };
}
