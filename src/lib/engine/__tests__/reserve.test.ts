import { describe, expect, it } from "vitest";
import { billMonthlyCents, fixedMonthlyNeed, reservePerPaycheck } from "../reserve";
import type { Bill } from "../types";
import { workedExample } from "./fixtures";

const jan = { year: 2027, month: 1 };

describe("Step 2 — bill monthly equivalents", () => {
  const bill = (b: Partial<Bill>): Bill => ({
    id: "b",
    name: "Bill",
    amountCents: 1000,
    frequency: "monthly",
    dueDay: 1,
    ...b,
  });

  it("monthly bill → its amount", () => {
    expect(billMonthlyCents(bill({}), jan)).toBe(1000);
  });

  it("weekly and biweekly round UP (they fund bills)", () => {
    // docs/03 checklist: $10.00 weekly → ceil(1000 × 52 / 12) = 4334
    expect(billMonthlyCents(bill({ frequency: "weekly", anchorDate: "2027-01-04" }), jan)).toBe(4334);
    // ceil(1000 × 26 / 12) = ceil(2166.67) = 2167
    expect(billMonthlyCents(bill({ frequency: "biweekly", anchorDate: "2027-01-04" }), jan)).toBe(2167);
  });

  it("yearly: $1,200 due in 3 months, $0 saved → $400 × 3 months, then $100", () => {
    const yearly = (month: number, saved: number) =>
      billMonthlyCents(
        bill({ amountCents: 120000, frequency: "yearly", dueDay: 15, dueMonth: 3, setAsideCents: saved }),
        { year: 2027, month },
      );
    expect(yearly(1, 0)).toBe(40000); // Jan: Jan, Feb, Mar left
    expect(yearly(2, 40000)).toBe(40000); // Feb
    expect(yearly(3, 80000)).toBe(40000); // Mar (due month counts)
    expect(yearly(4, 0)).toBe(10000); // after paying: ceil(120000 / 12)
  });

  it("yearly bill already fully saved needs nothing more", () => {
    expect(
      billMonthlyCents(
        bill({ amountCents: 50000, frequency: "yearly", dueMonth: 6, setAsideCents: 60000 }),
        jan,
      ),
    ).toBe(0);
  });
});

describe("Step 2 — fixed monthly need F", () => {
  it("worked example: F = 212700", () => {
    const f = fixedMonthlyNeed(workedExample());
    expect(f.totalCents).toBe(212700);
    expect(f.yearlySetAsideCents).toBe(0);
    expect(f.essentialsCents).toBe(40000);
  });

  it("Step 6: a paid-off debt's minimum stays in F as rollover while other debts remain", () => {
    const input = workedExample();
    input.debts[0].balanceCents = 0; // car paid off, Visa remains
    const f = fixedMonthlyNeed(input);
    expect(f).toMatchObject({ totalCents: 212700, debtMinimumsCents: 9000, rolloverCents: 32000 });
  });

  it("Step 6: all debts paid → rollover ends and F drops", () => {
    const input = workedExample();
    for (const d of input.debts) d.balanceCents = 0;
    expect(fixedMonthlyNeed(input)).toMatchObject({ totalCents: 212700 - 41000, rolloverCents: 0 });
  });

  it("yearly set-asides are part of F but tracked separately", () => {
    const input = workedExample();
    input.bills.push({
      id: "ins",
      name: "Car insurance",
      amountCents: 120000,
      frequency: "yearly",
      dueDay: 15,
      dueMonth: 3,
      setAsideCents: 0,
    });
    const f = fixedMonthlyNeed(input);
    expect(f.totalCents).toBe(212700 + 40000);
    expect(f.yearlySetAsideCents).toBe(40000);
  });
});

describe("Step 3 — reserve per base paycheck R", () => {
  it("one schedule: R = ceil(F / baseCount) = 53175", () => {
    expect(reservePerPaycheck(212700, workedExample().paySchedules)).toEqual({ job: 53175 });
  });

  it("several schedules share F by base monthly income", () => {
    const r = reservePerPaycheck(100000, [
      { id: "a", amountCents: 70000, frequency: "weekly", anchorDate: "2027-01-01" }, // 280000/month
      { id: "b", amountCents: 120000, frequency: "monthly", anchorDate: "2027-01-15" }, // 120000/month
    ]);
    // a: ceil(100000 × 280000 / (400000 × 4)) = 17500; b: ceil(100000 × 120000 / 400000) = 30000
    expect(r).toEqual({ a: 17500, b: 30000 });
  });

  it("no income → no reserve", () => {
    expect(reservePerPaycheck(5000, [])).toEqual({});
  });
});
