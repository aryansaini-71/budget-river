import { describe, expect, it } from "vitest";
import {
  planBasePaychecks,
  poolDebitsInMonth,
  requiredPoolStart,
  simulatePool,
} from "../cashflow";
import { workedExample } from "./fixtures";

describe("Step 4 — pool debits", () => {
  it("monthly bills and debt minimums on their due day", () => {
    const debits = poolDebitsInMonth(workedExample()).map((d) => `${d.date} ${d.name} ${d.amountCents}`);
    expect(debits).toEqual([
      "2027-01-01 Rent 110000",
      "2027-01-05 Car loan 32000",
      "2027-01-10 Netflix 1700",
      "2027-01-15 Phone 6000",
      "2027-01-20 Insurance 14000",
      "2027-01-25 Visa 9000",
    ]);
  });

  it("weekly bills on every date from anchorDate; yearly bills never touch the pool", () => {
    const input = workedExample({
      bills: [
        { id: "w", name: "Daycare", amountCents: 5000, frequency: "weekly", anchorDate: "2026-12-30" },
        { id: "y", name: "Insurance", amountCents: 120000, frequency: "yearly", dueDay: 15, dueMonth: 1 },
      ],
      debts: [],
    });
    expect(poolDebitsInMonth(input).map((d) => d.date)).toEqual([
      "2027-01-06",
      "2027-01-13",
      "2027-01-20",
      "2027-01-27",
    ]);
  });

  it("due day 31 in a short month falls on the last day", () => {
    const input = workedExample({
      month: { year: 2027, month: 2 },
      bills: [{ id: "x", name: "Gym", amountCents: 100, frequency: "monthly", dueDay: 31 }],
      debts: [],
    });
    expect(poolDebitsInMonth(input)[0].date).toBe("2027-02-28");
  });
});

describe("Step 4 — base paychecks feed the pool", () => {
  it("worked example: R 53175, essentials 10000 each, remainder 16825", () => {
    const pcs = planBasePaychecks(workedExample());
    expect(pcs.map((p) => p.date)).toEqual(["2027-01-01", "2027-01-08", "2027-01-15", "2027-01-22"]);
    for (const p of pcs) {
      expect(p).toMatchObject({ reserveCents: 53175, essentialsCents: 10000, yearlyCents: 0, remainderCents: 16825 });
    }
  });
});

describe("Step 4 — cash flow", () => {
  it("worked example: pool path from $1,200, never negative, ends at $1,200", () => {
    const input = workedExample();
    const r = simulatePool(input.poolStartCents, planBasePaychecks(input), poolDebitsInMonth(input));
    expect(r.timeline.map((t) => `${t.date} ${t.balanceCents}`)).toEqual([
      "2027-01-01 53175",
      "2027-01-05 21175",
      "2027-01-08 64350",
      "2027-01-10 62650",
      "2027-01-15 99825",
      "2027-01-20 85825",
      "2027-01-22 129000",
      "2027-01-25 120000",
    ]);
    expect(r.lowest).toEqual({ date: "2027-01-05", balanceCents: 21175 });
    expect(r.endCents).toBe(120000);
    expect(r.topUps).toEqual([]);
    expect(r.dryWarnings).toEqual([]);
  });

  it("requiredPoolStart for the worked example is 98825", () => {
    expect(requiredPoolStart(workedExample())).toBe(98825);
  });

  it("adding a yearly bill does not change requiredPoolStart", () => {
    const input = workedExample();
    input.bills.push({
      id: "car-ins",
      name: "Car insurance",
      amountCents: 120000,
      frequency: "yearly",
      dueDay: 15,
      dueMonth: 3,
      setAsideCents: 0,
    });
    expect(requiredPoolStart(input)).toBe(98825);
  });

  it("timing gap: top-up from the latest base paycheck before the bill; extra stays in the pool", () => {
    const input = workedExample({ poolStartCents: 90000 });
    const r = simulatePool(90000, planBasePaychecks(input), poolDebitsInMonth(input));
    // Jan 1: 90000 + 43175 − 110000 = 23175; Jan 5: −32000 → short 8825.
    expect(r.topUps).toEqual([
      { paycheckDate: "2027-01-01", scheduleId: "job", amountCents: 8825, billName: "Car loan", billDate: "2027-01-05" },
    ]);
    expect(r.dryWarnings).toEqual([]);
    expect(r.lowest.balanceCents).toBe(0);
    // Without the top-up the month would end at 90000; the 8825 stays in the pool.
    expect(r.endCents).toBe(98825);
  });

  it("gap before the month's first payday → dry-channel warning, no reach-back", () => {
    const input = workedExample({
      poolStartCents: 50000,
      paySchedules: [{ id: "job", amountCents: 70000, frequency: "weekly", anchorDate: "2027-01-02" }],
    });
    const r = simulatePool(50000, planBasePaychecks(input), poolDebitsInMonth(input));
    expect(r.dryWarnings[0]).toEqual({ date: "2027-01-01", billName: "Rent", shortCents: 60000 });
    expect(r.topUps).toEqual([]);
  });

  it("top-up bigger than the paycheck's remainder → takes what it can, warns for the rest", () => {
    const input = workedExample({ poolStartCents: 70000 });
    const r = simulatePool(70000, planBasePaychecks(input), poolDebitsInMonth(input));
    // Jan 1 → 3175; Jan 5 → −28825; Jan 1 paycheck can give its whole remainder 16825.
    expect(r.topUps[0]).toMatchObject({ paycheckDate: "2027-01-01", amountCents: 16825 });
    expect(r.dryWarnings[0]).toEqual({ date: "2027-01-05", billName: "Car loan", shortCents: 12000 });
  });
});
