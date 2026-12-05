import { describe, expect, it } from "vitest";
import { planMonth } from "../index";
import { paydaysInMonth, type PaySchedule } from "../paydays";
import { workedExample } from "./fixtures";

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

  it("monthly: the anchor's day, clamped to short months; a weekend payday moves to the Friday before", () => {
    const monthly: PaySchedule = {
      id: "m",
      amountCents: 400000,
      frequency: "monthly",
      anchorDate: "2027-01-31",
    };
    expect(summary(monthly, 2027, 2)).toEqual(["2027-02-26 base 400000"]); // Feb 28 2027 is a Sunday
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

  it("semimonthly defaults to the 1st and 15th (pattern 1_15)", () => {
    const semi: PaySchedule = { id: "s", amountCents: 200000, frequency: "semimonthly", anchorDate: "2027-03-15" };
    expect(summary({ ...semi, semimonthlyPattern: "1_15" }, 2027, 3)).toEqual(summary(semi, 2027, 3));
  });

  // Planner update 10.
  it("semimonthly 15_last, Feb 2027: Feb 15 and Feb 26 (the 28th is a Sunday)", () => {
    const semi: PaySchedule = {
      id: "s", amountCents: 200000, frequency: "semimonthly", anchorDate: "2027-01-15", semimonthlyPattern: "15_last",
    };
    expect(summary(semi, 2027, 2)).toEqual(["2027-02-15 base 200000", "2027-02-26 base 200000"]);
    expect(summary(semi, 2027, 3)).toEqual(["2027-03-15 base 200000", "2027-03-31 base 200000"]);
  });

  it("semimonthly 1_15, May 2027: May 1 is a Saturday → paid Apr 30, still a May paycheck, credited May 1", () => {
    const semi: PaySchedule = {
      id: "s", amountCents: 200000, frequency: "semimonthly", anchorDate: "2027-01-15", semimonthlyPattern: "1_15",
    };
    const may = paydaysInMonth(semi, { year: 2027, month: 5 }, []);
    expect(may.map((p) => [p.normalDate, p.paidDate, p.date, p.kind])).toEqual([
      ["2027-05-01", "2027-04-30", "2027-05-01", "base"],
      ["2027-05-15", "2027-05-14", "2027-05-14", "base"], // the 15th is a Saturday too
    ]);
    // April doesn't count it: April's own paychecks only.
    expect(paydaysInMonth(semi, { year: 2027, month: 4 }, []).map((p) => p.normalDate)).toEqual(["2027-04-01", "2027-04-15"]);
  });

  it("weekly and biweekly follow their anchor, even on a weekend", () => {
    const saturdays: PaySchedule = { ...weekly, anchorDate: "2027-01-02" };
    expect(paydaysInMonth(saturdays, { year: 2027, month: 1 }, [])[0]).toMatchObject({ date: "2027-01-02", paidDate: "2027-01-02" });
  });

  it("'Paid on a different day?': an override with newDate, matched by the normal date (Good Friday)", () => {
    const march = paydaysInMonth(weekly, { year: 2027, month: 3 }, [{ date: "2027-03-26", scheduleId: "job", newDate: "2027-03-25" }]);
    const moved = march.find((p) => p.normalDate === "2027-03-26")!;
    expect(moved).toMatchObject({ date: "2027-03-25", paidDate: "2027-03-25", amountCents: 70000, overridden: true });
    expect(march.map((p) => p.kind)).toEqual(["base", "base", "base", "base"]);
  });

  it("an override can change the amount and the day; a move into the previous month is credited on the 1st", () => {
    const out = paydaysInMonth(weekly, { year: 2027, month: 1 }, [
      { date: "2027-01-01", scheduleId: "job", amountCents: 65000, newDate: "2026-12-31" },
    ]);
    expect(out[0]).toMatchObject({ normalDate: "2027-01-01", paidDate: "2026-12-31", date: "2027-01-01", amountCents: 65000, kind: "base" });
  });

  it("a paycheck moved into the next month stays in its month, credited on the last day", () => {
    const out = paydaysInMonth(weekly, { year: 2027, month: 1 }, [{ date: "2027-01-29", scheduleId: "job", newDate: "2027-02-01" }]);
    expect(out[4]).toMatchObject({ normalDate: "2027-01-29", paidDate: "2027-02-01", date: "2027-01-31", kind: "bonus" });
  });
});

describe("moved paydays in the month plan (Planner update 10)", () => {
  it("May 2027 semimonthly 1_15: the paycheck paid Apr 30 is May's first base paycheck, credited May 1", () => {
    const plan = planMonth(
      workedExample({
        month: { year: 2027, month: 5 },
        paySchedules: [{ id: "s", amountCents: 150000, frequency: "semimonthly", anchorDate: "2027-01-15", semimonthlyPattern: "1_15" }],
      }),
    );
    expect(plan.paychecks.map((p) => [p.date, p.paidDate, p.kind])).toEqual([
      ["2027-05-01", "2027-04-30", "base"],
      ["2027-05-14", "2027-05-14", "base"],
    ]);
  });
});
