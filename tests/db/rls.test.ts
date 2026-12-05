// RLS: user B can't read, change or delete user A's rows, for every table
// (CLAUDE.md rule 3, docs/06 "RLS test"). Plus the rules that keep balances
// changing only through movements.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { admin, anon, createTestUser, dbQuery, deleteTestUser, hasDbEnv, type TestUser } from "./helpers";

let A: TestUser;
let B: TestUser;
const ids: Record<string, string> = {};

async function insertAs(user: TestUser, table: string, row: Record<string, unknown>) {
  const { data, error } = await user.client.from(table).insert(row).select("id").single();
  if (error) throw new Error(`${table}: ${error.message}`);
  return data.id as string;
}

describe.skipIf(!hasDbEnv)("RLS on every table (hosted dev project)", () => {
  beforeAll(async () => {
    A = await createTestUser("a");
    B = await createTestUser("b");

    ids.accounts = await insertAs(A, "accounts", { nickname: "Visa", bank: "RBC", type: "credit_card", last4: "1234" });
    ids.pay_schedules = await insertAs(A, "pay_schedules", {
      name: "Job", amount_cents: 70000, frequency: "weekly", anchor_date: "2027-01-01", account_id: ids.accounts,
    });
    ids.paycheck_overrides = await insertAs(A, "paycheck_overrides", {
      schedule_id: ids.pay_schedules, pay_date: "2027-01-08", amount_cents: 50000,
    });
    ids.bills = await insertAs(A, "bills", { name: "Rent", amount_cents: 110000, frequency: "monthly", due_day: 1 });
    ids.yearly = await insertAs(A, "bills", {
      name: "Car insurance", amount_cents: 120000, frequency: "yearly", due_day: 15, due_month: 3, set_aside_cents: 20000,
    });
    ids.essentials = await insertAs(A, "essentials", { name: "Groceries", monthly_cents: 40000 });
    ids.debts = await insertAs(A, "debts", {
      name: "Visa", kind: "credit_card", account_id: ids.accounts, original_balance_cents: 250000,
      balance_cents: 250000, apr_bps: 2099, min_payment_cents: 9000, due_day: 25, rank: 1,
    });
    ids.savings_goals = await insertAs(A, "savings_goals", { name: "Trip", target_cents: 100000, rank: 1 });
    ids.allocation_overrides = await insertAs(A, "allocation_overrides", {
      pay_date: "2027-01-01", schedule_id: ids.pay_schedules, channel: "fun", amount_cents: 5000, absorb_from: "savings", note: "gift",
    });
    ids.month_plans = await insertAs(A, "month_plans", {
      year: 2027, month: 1, engine_version: "test", input_json: {}, output_json: {},
    });
    const mv = await A.client.rpc("apply_movement", { p_kind: "to_pond", p_amount_cents: 1000, p_date: "2027-01-01" });
    if (mv.error) throw mv.error;
    ids.movements = mv.data as string;
    ids.imports = await insertAs(A, "imports", { bank: "RBC", status: "done" });
    ids.transactions = await insertAs(A, "transactions", {
      date: "2027-01-03", description: "COFFEE", amount_cents: -450, dedupe_hash: "h1", import_id: ids.imports, source: "import",
    });
    ids.recurring_merchants = await insertAs(A, "recurring_merchants", {
      merchant_key: "netflix", kind: "subscription", avg_amount_cents: -1700, interval_days: 30,
    });
    ids.category_limits = await insertAs(A, "category_limits", { category: "Dining", monthly_cents: 20000 });
    const ch = await admin()
      .from("challenges")
      .insert({ slug: `test-${A.id}`, title: "No delivery week", description: "test", days: 7 })
      .select("id")
      .single();
    if (ch.error) throw ch.error;
    ids.challenges = ch.data.id;
    ids.user_challenges = await insertAs(A, "user_challenges", {
      challenge_id: ids.challenges, starts_on: "2027-01-01", ends_on: "2027-01-07",
    });
  });

  afterAll(async () => {
    if (ids.challenges) await admin().from("challenges").delete().eq("id", ids.challenges);
    await deleteTestUser(A);
    await deleteTestUser(B);
  });

  // [table, primary key column, a column B tries to change (null: no UPDATE grant at all)]
  const tables: [string, string, Record<string, unknown> | null][] = [
    ["profiles", "user_id", { display_name: "hacked" }],
    ["accounts", "id", { nickname: "hacked" }],
    ["pay_schedules", "id", { name: "hacked" }],
    ["paycheck_overrides", "id", { received: true }],
    ["bills", "id", { name: "hacked" }],
    ["essentials", "id", { name: "hacked" }],
    ["debts", "id", { name: "hacked" }],
    ["savings_goals", "id", { name: "hacked" }],
    ["pond", "user_id", null],
    ["allocation_overrides", "id", { note: "hacked" }],
    ["month_plans", "id", { status: "complete" }],
    ["movements", "id", null],
    ["imports", "id", { bank: "hacked" }],
    ["transactions", "id", { note: "hacked" }],
    ["recurring_merchants", "id", { status: "dismissed" }],
    ["category_limits", "id", { monthly_cents: 1 }],
    ["user_challenges", "id", { status: "won" }],
  ];

  it.each(tables)("%s: B can't read, change or delete A's row; A still has it", async (table, key, change) => {
    const keyValue = key === "user_id" ? A.id : ids[table];

    const read = await B.client.from(table).select("*").eq(key, keyValue);
    expect(read.error).toBeNull();
    expect(read.data).toEqual([]);

    if (change) {
      const upd = await B.client.from(table).update(change).eq(key, keyValue).select();
      expect(upd.error === null ? upd.data : []).toEqual([]);
    }
    const del = await B.client.from(table).delete().eq(key, keyValue).select();
    expect(del.error === null ? del.data : []).toEqual([]);

    const mine = await A.client.from(table).select("*").eq(key, keyValue);
    expect(mine.error).toBeNull();
    expect(mine.data).toHaveLength(1);
    if (change) expect(mine.data![0]).not.toMatchObject(change);
  });

  it("signed-out (anon) clients have no access to any table at all", async () => {
    for (const table of [...tables.map(([t]) => t), "challenges"]) {
      const r = await anon().from(table).select("*").limit(1);
      expect(r.error?.code, table).toBe("42501"); // permission denied, not just 0 rows
    }
  });

  it("B can't insert a row for A, or point at A's account", async () => {
    const forA = await B.client.from("essentials").insert({ user_id: A.id, name: "x", monthly_cents: 100 });
    expect(forA.error).not.toBeNull();
    const usesA = await B.client
      .from("bills")
      .insert({ name: "x", amount_cents: 100, frequency: "monthly", due_day: 1, account_id: ids.accounts });
    expect(usesA.error).not.toBeNull();
  });

  it("challenges: global list, readable by signed-in users, not writable", async () => {
    const read = await B.client.from("challenges").select("id").eq("id", ids.challenges);
    expect(read.data).toHaveLength(1);
    const write = await B.client.from("challenges").insert({ slug: "x", title: "x", description: "x", days: 1 });
    expect(write.error).not.toBeNull();
  });
});

describe.skipIf(!hasDbEnv)("sign-up defaults and balances (hosted dev project)", () => {
  let C: TestUser;
  beforeAll(async () => {
    C = await createTestUser("c");
  });
  afterAll(async () => deleteTestUser(C));

  it("a new user gets a profile, a pond and an undeletable General savings goal", async () => {
    const profile = await C.client.from("profiles").select("currency, bonus_rule, pond_target_cents").single();
    expect(profile.data).toEqual({ currency: "CAD", bonus_rule: "debt", pond_target_cents: 100000 });
    const pond = await C.client.from("pond").select("balance_cents").single();
    expect(pond.data).toEqual({ balance_cents: 0 });
    const goal = await C.client.from("savings_goals").select("id, name, target_cents, is_default").eq("is_default", true).single();
    expect(goal.data).toMatchObject({ name: "General savings", target_cents: null, is_default: true });
    const del = await C.client.from("savings_goals").delete().eq("id", goal.data!.id).select();
    expect(del.data).toEqual([]);
    const second = await C.client.from("savings_goals").insert({ name: "Another default", is_default: true });
    expect(second.error).not.toBeNull();
  });

  it("balances can't be edited directly, only through movements", async () => {
    const debt = await C.client
      .from("debts")
      .insert({ name: "Card", kind: "credit_card", original_balance_cents: 10000, balance_cents: 10000, apr_bps: 1999, min_payment_cents: 1000, due_day: 5, rank: 1 })
      .select("id")
      .single();
    expect(debt.error).toBeNull();
    const direct = await C.client.from("debts").update({ balance_cents: 0 }).eq("id", debt.data!.id);
    expect(direct.error?.code).toBe("42501"); // no UPDATE grant on balance_cents
    const goal = await C.client.from("savings_goals").select("id").eq("is_default", true).single();
    const savedDirect = await C.client.from("savings_goals").update({ saved_cents: 999 }).eq("id", goal.data!.id);
    expect(savedDirect.error?.code).toBe("42501");
    const flagDirect = await C.client.from("savings_goals").update({ is_default: false }).eq("id", goal.data!.id);
    expect(flagDirect.error?.code).toBe("42501");
    const pondDirect = await C.client.from("pond").update({ balance_cents: 999 }).eq("user_id", C.id);
    expect(pondDirect.error?.code).toBe("42501");

    const pay = await C.client.rpc("apply_movement", {
      p_kind: "debt_payment", p_amount_cents: 4000, p_date: "2027-01-05", p_debt_id: debt.data!.id, p_channel: "extraDebt",
    });
    expect(pay.error).toBeNull();
    const after = await C.client.from("debts").select("balance_cents, paid_off_at").eq("id", debt.data!.id).single();
    expect(after.data).toEqual({ balance_cents: 6000, paid_off_at: null });

    const payOff = await C.client.rpc("apply_movement", {
      p_kind: "debt_payment", p_amount_cents: 6000, p_date: "2027-02-05", p_debt_id: debt.data!.id,
    });
    expect(payOff.error).toBeNull();
    const paid = await C.client.from("debts").select("balance_cents, paid_off_at").eq("id", debt.data!.id).single();
    expect(paid.data).toEqual({ balance_cents: 0, paid_off_at: "2027-02-05" });

    const corr = await C.client.rpc("correct_balance", {
      p_target: "debt", p_id: debt.data!.id, p_new_balance_cents: 2500, p_date: "2027-02-20", p_note: "card purchases",
    });
    expect(corr.error).toBeNull();
    const mv = await C.client.from("movements").select("kind, amount_cents, balance_after_cents").eq("id", corr.data as string).single();
    expect(mv.data).toEqual({ kind: "balance_correction", amount_cents: 2500, balance_after_cents: 2500 }); // went up: positive
    const down = await C.client.rpc("correct_balance", { p_target: "debt", p_id: debt.data!.id, p_new_balance_cents: 2000, p_date: "2027-02-21" });
    const mvDown = await C.client.from("movements").select("amount_cents, balance_after_cents").eq("id", down.data as string).single();
    expect(mvDown.data).toEqual({ amount_cents: -500, balance_after_cents: 2000 }); // went down: negative
    const up = await C.client.rpc("correct_balance", { p_target: "debt", p_id: debt.data!.id, p_new_balance_cents: 2500, p_date: "2027-02-22" });
    expect(up.error).toBeNull();
    const back = await C.client.rpc("correct_balance", { p_target: "debt", p_id: debt.data!.id, p_new_balance_cents: 2500, p_date: "2027-02-22" });
    expect(back.data).toBeNull(); // no change → no movement
    const reopened = await C.client.from("debts").select("balance_cents, paid_off_at").eq("id", debt.data!.id).single();
    expect(reopened.data).toEqual({ balance_cents: 2500, paid_off_at: null });
    const bad = await admin().from("movements").insert({ user_id: C.id, date: "2027-01-01", kind: "to_pond", amount_cents: 1, balance_after_cents: 1 });
    expect(bad.error).not.toBeNull(); // balance_after_cents only on corrections
  });

  it("pond and savings: to / from, and never below 0", async () => {
    expect((await C.client.rpc("apply_movement", { p_kind: "to_pond", p_amount_cents: 3000, p_date: "2027-01-01" })).error).toBeNull();
    const tooMuch = await C.client.rpc("apply_movement", { p_kind: "from_pond", p_amount_cents: 5000, p_date: "2027-01-02" });
    expect(tooMuch.error).not.toBeNull();
    expect((await C.client.from("pond").select("balance_cents").single()).data).toEqual({ balance_cents: 3000 });
  });

  it("yearly bill: set-aside goes up with to_bill_set_aside, down when the bill is paid", async () => {
    const bill = await C.client
      .from("bills")
      .insert({ name: "Insurance", amount_cents: 120000, frequency: "yearly", due_day: 15, due_month: 3 })
      .select("id")
      .single();
    const id = bill.data!.id;
    await C.client.rpc("apply_movement", { p_kind: "to_bill_set_aside", p_amount_cents: 40000, p_date: "2027-01-01", p_bill_id: id });
    expect((await C.client.from("bills").select("set_aside_cents").eq("id", id).single()).data).toEqual({ set_aside_cents: 40000 });
    await C.client.rpc("apply_movement", { p_kind: "bill_paid", p_amount_cents: 120000, p_date: "2027-03-15", p_bill_id: id });
    expect((await C.client.from("bills").select("set_aside_cents").eq("id", id).single()).data).toEqual({ set_aside_cents: 0 });
  });

  it("movements can't be written directly, and an RPC can't touch another user's rows", async () => {
    const direct = await C.client.from("movements").insert({ date: "2027-01-01", kind: "to_pond", amount_cents: 1 });
    expect(direct.error).not.toBeNull();
    const other = await createTestUser("d");
    try {
      const otherGoal = await other.client.from("savings_goals").select("id").eq("is_default", true).single();
      const steal = await C.client.rpc("apply_movement", {
        p_kind: "to_savings", p_amount_cents: 100, p_date: "2027-01-01", p_goal_id: otherGoal.data!.id,
      });
      expect(steal.error).not.toBeNull();
    } finally {
      await deleteTestUser(other);
    }
  });
});

// Planner update 10: the two SECURITY DEFINER functions skip RLS, so they must
// check ownership themselves, pin search_path and be callable by signed-in users only.
describe.skipIf(!hasDbEnv)("balance functions are locked down (hosted dev project)", () => {
  let A: TestUser;
  let B: TestUser;
  const ids: Record<string, string> = {};
  const snapshot = async () => {
    const db = admin();
    const [debt, goal, bill, pond, moves] = await Promise.all([
      db.from("debts").select("balance_cents").eq("id", ids.debt).single(),
      db.from("savings_goals").select("saved_cents").eq("id", ids.goal).single(),
      db.from("bills").select("set_aside_cents").eq("id", ids.bill).single(),
      db.from("pond").select("balance_cents").eq("user_id", A.id).single(),
      db.from("movements").select("id", { count: "exact", head: true }).in("user_id", [A.id, B.id]),
    ]);
    return { debt: debt.data, goal: goal.data, bill: bill.data, pond: pond.data, movements: moves.count };
  };

  beforeAll(async () => {
    A = await createTestUser("a2");
    B = await createTestUser("b2");
    ids.debt = (await A.client.from("debts").insert({ name: "Card", kind: "credit_card", original_balance_cents: 50000, balance_cents: 50000, apr_bps: 1999, min_payment_cents: 2500, due_day: 5, rank: 1 }).select("id").single()).data!.id;
    ids.goal = (await A.client.from("savings_goals").select("id").eq("is_default", true).single()).data!.id;
    ids.bill = (await A.client.from("bills").insert({ name: "Insurance", amount_cents: 120000, frequency: "yearly", due_day: 15, due_month: 3 }).select("id").single()).data!.id;
    await A.client.rpc("apply_movement", { p_kind: "to_pond", p_amount_cents: 5000, p_date: "2027-01-01" });
    await A.client.rpc("apply_movement", { p_kind: "to_savings", p_amount_cents: 5000, p_date: "2027-01-01", p_goal_id: ids.goal });
  });
  afterAll(async () => {
    await deleteTestUser(A);
    await deleteTestUser(B);
  });

  it("B can't move money on A's debt, goal or bill, and nothing changes", async () => {
    const before = await snapshot();
    const calls = [
      { p_kind: "debt_payment", p_debt_id: ids.debt },
      { p_kind: "to_savings", p_goal_id: ids.goal },
      { p_kind: "from_savings", p_goal_id: ids.goal },
      { p_kind: "to_bill_set_aside", p_bill_id: ids.bill },
      { p_kind: "bill_paid", p_bill_id: ids.bill },
    ];
    for (const c of calls) {
      const r = await B.client.rpc("apply_movement", { ...c, p_amount_cents: 1000, p_date: "2027-01-10" });
      expect(r.error?.code, c.p_kind).toBe("42501");
    }
    expect(await snapshot()).toEqual(before);
  });

  it("B can't correct A's balances; B's pond calls only touch B's own pond", async () => {
    const before = await snapshot();
    for (const [target, id] of [["debt", ids.debt], ["goal", ids.goal], ["bill_set_aside", ids.bill]]) {
      const r = await B.client.rpc("correct_balance", { p_target: target, p_id: id, p_new_balance_cents: 0, p_date: "2027-01-10" });
      expect(r.error?.code, target).toBe("42501");
    }
    // 'pond' ignores p_id and always means the caller's own pond.
    const pond = await B.client.rpc("correct_balance", { p_target: "pond", p_id: ids.debt, p_new_balance_cents: 0, p_date: "2027-01-10" });
    expect(pond.error).toBeNull();
    expect(pond.data).toBeNull(); // B's pond was already 0
    const fromPond = await B.client.rpc("apply_movement", { p_kind: "from_pond", p_amount_cents: 1000, p_date: "2027-01-10" });
    expect(fromPond.error).not.toBeNull(); // B's pond is empty; A's 5000 is out of reach
    expect(await snapshot()).toEqual(before);
  });

  it("signed-out callers can't run either function", async () => {
    const a = await anon().rpc("apply_movement", { p_kind: "to_pond", p_amount_cents: 100, p_date: "2027-01-10" });
    const c = await anon().rpc("correct_balance", { p_target: "pond", p_id: ids.debt, p_new_balance_cents: 0, p_date: "2027-01-10" });
    expect(a.error?.code).toBe("42501");
    expect(c.error?.code).toBe("42501");
  });

  it("catalog: SECURITY DEFINER, search_path = '', execute for authenticated only", () => {
    const rows = dbQuery<{ proname: string; prosecdef: boolean; proconfig: string[] | null; acl: string[] }>(
      "select p.proname, p.prosecdef, p.proconfig, coalesce(p.proacl::text[], '{}') as acl from pg_proc p " +
        "join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' " +
        "and p.proname in ('apply_movement', 'correct_balance') order by 1",
    );
    expect(rows.map((r) => r.proname)).toEqual(["apply_movement", "correct_balance"]);
    for (const r of rows) {
      expect(r.prosecdef).toBe(true);
      expect(r.proconfig).toEqual(['search_path=""']);
      expect(r.acl.some((e) => e.startsWith("authenticated=X"))).toBe(true);
      expect(r.acl.some((e) => e.startsWith("anon="))).toBe(false);
      expect(r.acl.some((e) => e.startsWith("="))).toBe(false); // no PUBLIC entry
    }
  });
});

describe.skipIf(!hasDbEnv)("pay schedule rules (hosted dev project)", () => {
  let U: TestUser;
  beforeAll(async () => {
    U = await createTestUser("pay");
  });
  afterAll(async () => deleteTestUser(U));

  it("semi-monthly needs a pattern; other frequencies can't have one", async () => {
    const base = { name: "Job", amount_cents: 150000, anchor_date: "2027-01-15" };
    expect((await U.client.from("pay_schedules").insert({ ...base, frequency: "semimonthly" })).error?.code).toBe("23514");
    expect((await U.client.from("pay_schedules").insert({ ...base, frequency: "weekly", semimonthly_pattern: "1_15" })).error?.code).toBe("23514");
    expect((await U.client.from("pay_schedules").insert({ ...base, frequency: "semimonthly", semimonthly_pattern: "15_last" })).error).toBeNull();
  });

  it("a paycheck override changes the amount, the day, or both", async () => {
    const s = await U.client.from("pay_schedules").insert({ name: "W", amount_cents: 70000, frequency: "weekly", anchor_date: "2027-03-26" }).select("id").single();
    const o = { schedule_id: s.data!.id };
    expect((await U.client.from("paycheck_overrides").insert({ ...o, pay_date: "2027-03-19" })).error?.code).toBe("23514");
    expect((await U.client.from("paycheck_overrides").insert({ ...o, pay_date: "2027-03-26", new_date: "2027-03-25" })).error).toBeNull();
    expect((await U.client.from("paycheck_overrides").insert({ ...o, pay_date: "2027-04-02", amount_cents: 65000, new_date: "2027-04-01" })).error).toBeNull();
    expect((await U.client.from("paycheck_overrides").insert({ ...o, pay_date: "2027-04-09", new_date: "2027-06-01" })).error?.code).toBe("23514");
  });
});
