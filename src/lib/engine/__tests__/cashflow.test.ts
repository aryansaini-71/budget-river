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
  it("worked example: pool path from $1,420, never negative, ends at $1,420", () => {
    const input = workedExample();
    const r = simulatePool(input.poolStartCents, planBasePaychecks(input), poolDebitsInMonth(input));
    expect(r.timeline.map((t) => `${t.date} ${t.balanceCents}`)).toEqual([
      "2027-01-01 75175",
      "2027-01-05 43175",
      "2027-01-08 86350",
      "2027-01-10 84650",
      "2027-01-15 121825",
      "2027-01-20 107825",
      "2027-01-22 151000",
      "2027-01-25 142000",
    ]);
    expect(r.lowest).toEqual({ date: "2027-01-05", balanceCents: 43175 });
    expect(r.endCents).toBe(142000);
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

describe("Step 4 — unpaid bills are caught up (Planner update 3)", () => {
  it("pool too small for rent → pool 0, unpaid carried, next paycheck's reserve = R + unpaid", () => {
    const input = workedExample({
      poolStartCents: 50000,
      paySchedules: [{ id: "job", amountCents: 150000, frequency: "weekly", anchorDate: "2027-01-02" }],
    });
    const r = simulatePool(50000, planBasePaychecks(input), poolDebitsInMonth(input));
    expect(r.dryWarnings[0]).toEqual({ date: "2027-01-01", billName: "Rent", shortCents: 60000 });
    expect(r.timeline[0]).toEqual({ date: "2027-01-01", balanceCents: 0 });
    expect(r.paychecks[0]).toMatchObject({
      date: "2027-01-02",
      reserveCents: 53175 + 60000,
      catchUpCents: 60000,
      catchUps: [{ billName: "Rent", cents: 60000 }],
      remainderCents: 150000 - 113175,
    });
    // The catch-up pays the late bill; only the normal reserve (minus essentials) reaches the pool.
    expect(r.timeline[1]).toEqual({ date: "2027-01-02", balanceCents: 53175 - 10000 });
    expect(r.paychecks[1].catchUpCents).toBe(0);
    expect(r.unpaidCarryOut).toEqual([]);
  });

  it("a catch-up bigger than the paycheck takes all of it; the rest waits for the next paycheck", () => {
    const input = workedExample({
      poolStartCents: 0,
      paySchedules: [{ id: "job", amountCents: 70000, frequency: "weekly", anchorDate: "2027-01-02" }],
    });
    const r = simulatePool(0, planBasePaychecks(input), poolDebitsInMonth(input));
    // Rent 110000 unpaid on Jan 1. Jan 2 pays 70000 of it, Jan 9 the other 40000.
    expect(r.paychecks[0]).toMatchObject({ catchUpCents: 70000, reserveCents: 70000, remainderCents: 0 });
    expect(r.paychecks[1].catchUps[0]).toEqual({ billName: "Rent", cents: 40000 });
  });

  it("no later base paycheck this month → carried out to next month", () => {
    const input = workedExample();
    const debits = [...poolDebitsInMonth(input), { date: "2027-01-30", name: "Big", amountCents: 200000 }];
    const r = simulatePool(120000, planBasePaychecks(input), debits);
    // Jan 30: 120000 − 200000 → top-up 16825 from Jan 22, the rest unpaid.
    expect(r.unpaidCarryOut).toEqual([{ billName: "Big", cents: 63175, date: "2027-01-30" }]);
    expect(r.endCents).toBe(0);
  });

  it("unpaid carried in from last month is the first base paycheck's first claim", () => {
    const input = workedExample({ unpaidCarryIn: [{ billName: "Phone", cents: 5000, date: "2026-12-15" }] });
    const r = simulatePool(input.poolStartCents, planBasePaychecks(input), poolDebitsInMonth(input), {
      unpaidIn: input.unpaidCarryIn,
    });
    expect(r.paychecks[0]).toMatchObject({ reserveCents: 58175, catchUpCents: 5000, remainderCents: 11825 });
  });
});

describe("essentials and yearly set-asides with two pay schedules", () => {
  it("weighted by each schedule's share of base income, then split evenly", () => {
    const input = workedExample({
      paySchedules: [
        { id: "a", amountCents: 100000, frequency: "weekly", anchorDate: "2027-01-01" },
        { id: "b", amountCents: 200000, frequency: "monthly", anchorDate: "2027-01-15" },
      ],
    });
    // Essentials 40000; a has 400000 of 600000 base income → ceil(26666.67) = 26667, b gets 13333.
    const pcs = planBasePaychecks(input);
    expect(pcs.map((p) => `${p.date} ${p.scheduleId} ${p.essentialsCents}`)).toEqual([
      "2027-01-01 a 6667",
      "2027-01-08 a 6667",
      "2027-01-15 a 6667",
      "2027-01-15 b 13333",
      "2027-01-22 a 6666",
    ]);
  });
});
