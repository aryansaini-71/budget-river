import { describe, expect, it } from "vitest";
import { paydaysInMonth, type PaySchedule } from "../paydays";

const weekly: PaySchedule = {
  id: "job",
  amountCents: 70000,
  frequency: "weekly",
  anchorDate: "2026-12-04", // a Friday
};

const summary = (s: PaySchedule, y: number, m: number, overrides = []) =>
  paydaysInMonth(s, { year: y, month: m }, overrides).map(
    (p) => `${p.date} ${p.kind} ${p.amountCents}`,
  );

describe("Step 1 — paydays in a month", () => {
  it("5-Friday month: 4 base + the last one is a bonus (worked example)", () => {
    expect(summary(weekly, 2027, 1)).toEqual([
      "2027-01-01 base 70000",
      "2027-01-08 base 70000",
      "2027-01-15 base 70000",
      "2027-01-22 base 70000",
      "2027-01-29 bonus 70000",
    ]);
  });

  it("4-Friday month: no bonus", () => {
    expect(summary(weekly, 2027, 2)).toEqual([
      "2027-02-05 base 70000",
      "2027-02-12 base 70000",
      "2027-02-19 base 70000",
      "2027-02-26 base 70000",
    ]);
  });

  it("an anchor date after the month still works (steps backwards)", () => {
    const later = { ...weekly, anchorDate: "2027-06-04" };
    expect(summary(later, 2027, 1)).toEqual(summary(weekly, 2027, 1));
  });

  it("biweekly month with 3 paydays: the 3rd is a bonus", () => {
    const biweekly: PaySchedule = {
      id: "b",
      amountCents: 150000,
      frequency: "biweekly",
      anchorDate: "2027-01-01",
    };
    expect(summary(biweekly, 2027, 1)).toEqual([
      "2027-01-01 base 150000",
      "2027-01-15 base 150000",
      "2027-01-29 bonus 150000",
    ]);
    expect(summary(biweekly, 2027, 2)).toEqual([
      "2027-02-12 base 150000",
      "2027-02-26 base 150000",
    ]);
  });

  it("semimonthly: the 1st and 15th, never a bonus", () => {
    const semi: PaySchedule = {
      id: "s",
      amountCents: 200000,
      frequency: "semimonthly",
      anchorDate: "2027-01-15",
    };
    expect(summary(semi, 2027, 3)).toEqual([
      "2027-03-01 base 200000",
      "2027-03-15 base 200000",
    ]);
  });

  it("monthly: the anchor's day, clamped to short months", () => {
    const monthly: PaySchedule = {
      id: "m",
      amountCents: 400000,
      frequency: "monthly",
      anchorDate: "2027-01-31",
    };
    expect(summary(monthly, 2027, 2)).toEqual(["2027-02-28 base 400000"]);
    expect(summary(monthly, 2027, 3)).toEqual(["2027-03-31 base 400000"]);
  });

  it("applies a paycheck override for that date", () => {
    const out = paydaysInMonth(weekly, { year: 2027, month: 1 }, [
      { date: "2027-01-08", scheduleId: "job", amountCents: 50000 },
      { date: "2027-01-08", scheduleId: "other-job", amountCents: 1 },
    ]);
    expect(out[1]).toMatchObject({ date: "2027-01-08", amountCents: 50000, overridden: true });
    expect(out[0].overridden).toBe(false);
  });
});
