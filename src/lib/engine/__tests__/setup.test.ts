import { describe, expect, it } from "vitest";
import { planBasePaychecks, poolDebitsInMonth, requiredPoolStart } from "../cashflow";
import { nextMonthInput, planMonth } from "../index";
import { workedExample } from "./fixtures";

// docs/03 "Setup month": the user signs up mid-month; plan only the rest of it.
const jan20 = (o = {}) => workedExample({ planFromDate: "2027-01-20", poolStartCents: 120000, ...o });

describe("setup month (planFromDate)", () => {
  it("sign up Jan 20 2027: plans Jan 22 & 29 only; Jan 29 is still the bonus wave", () => {
    const plan = planMonth(jan20());
    expect(plan.setupMonth).toBe(true);
    expect(plan.paychecks.map((p) => `${p.date} ${p.kind}`)).toEqual(["2027-01-22 base", "2027-01-29 bonus"]);
  });

  it("only bills and minimums due on or after the sign-up date", () => {
    expect(poolDebitsInMonth(jan20()).map((d) => `${d.date} ${d.name}`)).toEqual([
      "2027-01-20 Insurance",
      "2027-01-25 Visa",
    ]);
  });

  it("each remaining paycheck works like a normal one: R and essentials per paycheck unchanged", () => {
    const [p] = planBasePaychecks(jan20());
    expect(p).toMatchObject({ date: "2027-01-22", reserveDueCents: 53175, essentialsPlannedCents: 10000 });
  });

  it("requiredPoolStart covers only the rest of the month (Insurance is due before the next payday)", () => {
    expect(requiredPoolStart(jan20())).toBe(14000);
  });

  it("pool build is spread over the remaining base paychecks", () => {
    const plan = planMonth(jan20());
    expect(plan.poolTargetCents).toBe(142000);
    // Gap 22000, one base paycheck left; it can give at most its X (16825).
    expect(plan.paychecks[0]).toMatchObject({ poolBuildCents: 16825, remainderCents: 0, funCents: 0 });
    // As specced (build = target − start), the pool overshoots: 120000 − 14000 + 43175 + 16825 − 9000.
    // [for Planner] question in QUESTIONS.md.
    expect(plan.pool.endCents).toBe(157000);
  });

  it("no base paycheck left (sign up after the last one): flagged, nothing planned from base pay", () => {
    const plan = planMonth(jan20({ planFromDate: "2027-01-23" }));
    expect(plan.noBasePaychecksLeft).toBe(true);
    expect(plan.paychecks.map((p) => p.kind)).toEqual(["bonus"]);
  });

  it("a planFromDate on the 1st, or in another month, is a normal month", () => {
    expect(planMonth(workedExample({ planFromDate: "2027-01-01" })).setupMonth).toBe(false);
    expect(planMonth(workedExample({ planFromDate: "2026-12-20" })).setupMonth).toBe(false);
    expect(planMonth(workedExample({ planFromDate: "2026-12-20" })).paychecks).toHaveLength(5);
  });

  it("next month is a normal month (planFromDate dropped)", () => {
    const input = jan20();
    const feb = nextMonthInput(input, planMonth(input));
    expect(feb.planFromDate).toBeUndefined();
    expect(planMonth(feb).setupMonth).toBe(false);
  });
});
