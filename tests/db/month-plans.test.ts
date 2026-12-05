// M2 part C: rows → engine → month_plans, against the hosted dev project.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { recomputeMonthPlan } from "@/lib/plan/recompute";
import { createTestUser, deleteTestUser, hasDbEnv, type TestUser } from "./helpers";

describe.skipIf(!hasDbEnv)("recomputeMonthPlan (hosted dev project)", () => {
  let U: TestUser;
  beforeAll(async () => {
    U = await createTestUser("plan");
    const db = U.client;
    await db.from("profiles").update({ plan_start_date: "2027-01-20", pool_start_cents: 50000 }).eq("user_id", U.id);
    await db.from("pay_schedules").insert({ name: "Job", amount_cents: 70000, frequency: "weekly", anchor_date: "2027-01-01" });
    await db.from("bills").insert({ name: "Rent", amount_cents: 110000, frequency: "monthly", due_day: 1 });
    await db.from("essentials").insert({ name: "Groceries", monthly_cents: 40000 });
    await db.from("debts").insert({ name: "Visa", kind: "credit_card", original_balance_cents: 250000, balance_cents: 250000, apr_bps: 2099, min_payment_cents: 9000, due_day: 25, rank: 1 });
  });
  afterAll(async () => deleteTestUser(U));

  it("first run plans the setup month and saves it as active", async () => {
    const saved = await recomputeMonthPlan(U.client, U.id, new Date("2027-01-20T18:00:00Z"));
    expect(saved.input).toMatchObject({ month: { year: 2027, month: 1 }, planFromDate: "2027-01-20", poolStartCents: 50000 });
    expect(saved.plan.setupMonth).toBe(true);
    expect(saved.plan.paychecks.map((p) => p.date)).toEqual(["2027-01-22", "2027-01-29"]);
    const rows = await U.client.from("month_plans").select("year, month, status, engine_version");
    expect(rows.data).toEqual([{ year: 2027, month: 1, status: "active", engine_version: expect.any(String) }]);
  });

  it("running again in March: January frozen, February planned and complete, March active, pool carried", async () => {
    const saved = await recomputeMonthPlan(U.client, U.id, new Date("2027-03-02T18:00:00Z"));
    const rows = await U.client.from("month_plans").select("year, month, status, output_json").order("month");
    expect(rows.data!.map((r) => [r.month, r.status])).toEqual([[1, "complete"], [2, "complete"], [3, "active"]]);
    const feb = rows.data![1].output_json as { pool: { endCents: number } };
    expect(saved.input.poolStartCents).toBe(feb.pool.endCents);
  });

  it("recomputing the same month overwrites it in place", async () => {
    await U.client.from("essentials").insert({ name: "Gas", monthly_cents: 10000 });
    const saved = await recomputeMonthPlan(U.client, U.id, new Date("2027-03-15T18:00:00Z"));
    expect(saved.input.essentials).toHaveLength(2);
    const count = await U.client.from("month_plans").select("id", { count: "exact", head: true }).eq("month", 3);
    expect(count.count).toBe(1);
  });
});
