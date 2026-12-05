import { describe, expect, it } from "vitest";
import { planMonth } from "@/lib/engine";
import { workedExample } from "@/lib/engine/__tests__/fixtures";
import { buildEngineInput, planThrough, type PlanRows } from "../engine-input";

// Database rows for the docs/03 worked example ($700 weekly, January 2027).
// Only the columns the mapping reads matter; the rest are filler.
const meta = { user_id: "u", created_at: "2027-01-01T00:00:00Z", updated_at: null };

function exampleRows(): PlanRows {
  return {
    profile: { pond_target_cents: 100000, bonus_rule: "debt", plan_start_date: null, pool_start_cents: 142000 },
    paySchedules: [
      { ...meta, id: "job", name: "Job", amount_cents: 70000, frequency: "weekly", anchor_date: "2027-01-01", semimonthly_pattern: null, account_id: null, active: true },
    ],
    paycheckOverrides: [],
    bills: [
      bill("rent", "Rent", 110000, 1),
      bill("netflix", "Netflix", 1700, 10),
      bill("phone", "Phone", 6000, 15),
      bill("insurance", "Insurance", 14000, 20),
    ],
    essentials: [{ ...meta, id: "groceries", name: "Groceries", monthly_cents: 40000 }],
    debts: [
      debt("car", "Car loan", 1_200_000, 699, 32000, 5, 2),
      debt("visa", "Visa", 250_000, 2099, 9000, 25, 1),
    ],
    savingsGoals: [
      { ...meta, id: "general", name: "General savings", target_cents: null, saved_cents: 0, rank: 1, target_date: null, is_default: true },
    ],
    pond: { balance_cents: 0 },
    allocationOverrides: [],
  };
}

function bill(id: string, name: string, amount: number, dueDay: number): PlanRows["bills"][number] {
  return {
    ...meta, id, name, amount_cents: amount, frequency: "monthly", due_day: dueDay, due_month: null,
    anchor_date: null, set_aside_cents: 0, category: null, account_id: null, source: "manual",
  };
}

function debt(id: string, name: string, balance: number, apr: number, min: number, dueDay: number, rank: number): PlanRows["debts"][number] {
  return {
    ...meta, id, name, kind: "other", account_id: null, original_balance_cents: balance, balance_cents: balance,
    apr_bps: apr, min_payment_cents: min, due_day: dueDay, rank, paid_off_at: null,
  };
}

const JAN = { year: 2027, month: 1 };

describe("buildEngineInput: database rows → EngineInput", () => {
  it("worked-example rows give the same plan as the engine's worked example", () => {
    const input = buildEngineInput(exampleRows(), JAN, { poolStartCents: 142000 });
    expect(planMonth(input)).toEqual(planMonth(workedExample()));
  });

  it("skips paused pay schedules; maps the semi-monthly pattern, paycheck overrides and yearly set-asides", () => {
    const rows = exampleRows();
    rows.paySchedules.push(
      { ...rows.paySchedules[0], id: "old", active: false },
      { ...rows.paySchedules[0], id: "semi", frequency: "semimonthly", semimonthly_pattern: "15_last" },
    );
    rows.paycheckOverrides = [
      { ...meta, id: "o1", schedule_id: "job", pay_date: "2027-01-08", amount_cents: null, new_date: "2027-01-07", received: false },
      { ...meta, id: "o2", schedule_id: "job", pay_date: "2027-01-15", amount_cents: 65000, new_date: null, received: false },
    ];
    rows.bills.push({ ...bill("ins", "Car insurance", 120000, 15), frequency: "yearly", due_month: 3, set_aside_cents: 40000 });
    const input = buildEngineInput(rows, JAN, { poolStartCents: 0 });
    expect(input.paySchedules.map((s) => s.id)).toEqual(["job", "semi"]);
    expect(input.paySchedules[1]).toMatchObject({ frequency: "semimonthly", semimonthlyPattern: "15_last" });
    expect(input.paySchedules[0]).not.toHaveProperty("semimonthlyPattern");
    expect(input.paycheckOverrides).toEqual([
      { date: "2027-01-08", scheduleId: "job", newDate: "2027-01-07" },
      { date: "2027-01-15", scheduleId: "job", amountCents: 65000 },
    ]);
    expect(input.bills.at(-1)).toEqual({
      id: "ins", name: "Car insurance", amountCents: 120000, frequency: "yearly", dueDay: 15, dueMonth: 3, setAsideCents: 40000,
    });
  });

  it("maps allocation overrides with their notes", () => {
    const rows = exampleRows();
    rows.allocationOverrides = [
      { ...meta, id: "a", pay_date: "2027-01-08", schedule_id: "job", channel: "savings", amount_cents: 5000, absorb_from: "fun", note: "trip" },
    ];
    expect(buildEngineInput(rows, JAN, { poolStartCents: 0 }).allocationOverrides).toEqual([
      { paycheckDate: "2027-01-08", scheduleId: "job", channel: "savings", amountCents: 5000, absorbFrom: "fun", note: "trip" },
    ]);
  });
});

describe("planThrough: which month plans to (re)compute", () => {
  it("first plan: the setup month starts on plan_start_date with the onboarding pool", () => {
    const rows = exampleRows();
    rows.profile.plan_start_date = "2027-01-20";
    rows.profile.pool_start_cents = 50000;
    const plans = planThrough(rows, JAN);
    expect(plans).toHaveLength(1);
    expect(plans[0].input).toMatchObject({ month: JAN, planFromDate: "2027-01-20", poolStartCents: 50000 });
    expect(plans[0].plan.setupMonth).toBe(true);
  });

  it("next month carries the pool end and unpaid bills from last month's saved plan (as stored JSON)", () => {
    const rows = exampleRows();
    const [jan] = planThrough(rows, JAN);
    const saved = JSON.parse(JSON.stringify(jan));
    const plans = planThrough(rows, { year: 2027, month: 2 }, saved);
    expect(plans).toHaveLength(1);
    expect(plans[0].input.month).toEqual({ year: 2027, month: 2 });
    expect(plans[0].input.poolStartCents).toBe(jan.plan.pool.endCents);
    expect(plans[0].input.unpaidCarryIn ?? []).toEqual(jan.plan.unpaidCarryOut);
    expect(plans[0].input).not.toHaveProperty("planFromDate");
  });

  it("months with no saved plan in between are chained from the plan start", () => {
    const rows = exampleRows();
    rows.profile.plan_start_date = "2027-01-20";
    const plans = planThrough(rows, { year: 2027, month: 3 });
    expect(plans.map((p) => p.input.month.month)).toEqual([1, 2, 3]);
    expect(plans[1].input.poolStartCents).toBe(plans[0].plan.pool.endCents);
    expect(plans[2].input.poolStartCents).toBe(plans[1].plan.pool.endCents);
  });

  it("no plan start yet: just the target month, pool from onboarding (or 0)", () => {
    const rows = exampleRows();
    rows.profile.pool_start_cents = null;
    const plans = planThrough(rows, JAN);
    expect(plans).toHaveLength(1);
    expect(plans[0].input.poolStartCents).toBe(0);
  });

  it("a saved plan for the target month itself is recomputed from the month before it, not chained past", () => {
    const rows = exampleRows();
    const [jan] = planThrough(rows, JAN);
    const plans = planThrough(rows, JAN, jan);
    expect(plans).toHaveLength(1);
    expect(plans[0].input.month).toEqual(JAN);
  });
});
