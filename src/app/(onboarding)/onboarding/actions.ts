"use server";

// Onboarding steps 3–7 (docs/02). Each action validates again with the
// form's Zod schema, saves the user's rows (RLS scopes everything to them)
// and moves on. Balances users can't edit directly go through
// correct_balance, so even onboarding edits leave a movement.
import { redirect } from "next/navigation";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { z } from "zod";
import { createClient, getCurrentUser } from "@/lib/db/server";
import type { Database } from "@/lib/db/types";
import {
  accountsSchema,
  debtsSchema,
  expensesSchema,
  incomeSchema,
  startSchema,
  type AccountsForm,
  type DebtsForm,
  type ExpensesForm,
  type IncomeForm,
  type StartForm,
} from "@/lib/onboarding/schemas";
import { STEPS, type StepSlug } from "@/lib/onboarding/steps";
import { recomputeMonthPlan } from "@/lib/plan/recompute";
import { DEFAULT_TIMEZONE, todayIn } from "@/lib/plan/today";

type Db = SupabaseClient<Database>;
export type ActionResult = { error: string } | undefined;
type SyncTable = "pay_schedules" | "bills" | "essentials" | "accounts";

async function begin<S extends z.ZodType>(schema: S, raw: unknown) {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in");
  const parsed = schema.safeParse(raw);
  const db = await createClient();
  const profile = await db.from("profiles").select("timezone, onboarding_step, plan_start_date").eq("user_id", user.id).single();
  if (profile.error) throw profile.error;
  const today = todayIn(profile.data.timezone || DEFAULT_TIMEZONE, new Date());
  return { user, db, parsed, profile: profile.data, today };
}

/** Delete rows the user removed, update the ones kept, insert the new ones. Returns ids in input order. */
async function sync(
  db: Db,
  table: SyncTable,
  rows: { id?: string; insert: Record<string, unknown>; update: Record<string, unknown> }[],
): Promise<string[]> {
  const existing = await db.from(table).select("id");
  if (existing.error) throw existing.error;
  const known = new Set(existing.data.map((r) => r.id));
  const kept = new Set(rows.map((r) => r.id).filter((id): id is string => !!id && known.has(id)));
  const removed = [...known].filter((id) => !kept.has(id));
  if (removed.length) {
    const del = await db.from(table).delete().in("id", removed);
    if (del.error) throw del.error;
  }
  const ids: string[] = [];
  for (const r of rows) {
    if (r.id && kept.has(r.id)) {
      const up = await db.from(table).update(r.update as never).eq("id", r.id);
      if (up.error) throw up.error;
      ids.push(r.id);
    } else {
      const ins = await db.from(table).insert(r.insert as never).select("id").single();
      if (ins.error) throw ins.error;
      ids.push(ins.data.id);
    }
  }
  return ids;
}

async function correct(db: Db, target: "debt" | "bill_set_aside" | "pond", id: string, cents: number, today: string, note: string) {
  const r = await db.rpc("correct_balance", { p_target: target, p_id: id, p_new_balance_cents: cents, p_date: today, p_note: note });
  if (r.error) throw r.error;
}

/** Save progress, re-plan if the plan has started, then go to the next step. */
async function finish(
  ctx: Awaited<ReturnType<typeof begin>>,
  step: StepSlug,
): Promise<never> {
  const { db, user, profile } = ctx;
  const number = STEPS[step].number;
  if (profile.onboarding_step < number + 1) {
    const r = await db.from("profiles").update({ onboarding_step: number + 1 }).eq("user_id", user.id);
    if (r.error) throw r.error;
  }
  if (profile.plan_start_date) await recomputeMonthPlan(db, user.id, new Date());
  redirect(STEPS[step].next);
}

const invalid = { error: "Some fields need fixing. Check the highlighted rows." };

export async function saveIncome(raw: IncomeForm): Promise<ActionResult> {
  const ctx = await begin(incomeSchema, raw);
  if (!ctx.parsed.success) return invalid;
  const { schedules } = ctx.parsed.data as z.output<typeof incomeSchema>;
  await sync(
    ctx.db,
    "pay_schedules",
    schedules.map((s) => {
      const values = {
        name: s.name,
        amount_cents: s.amountCents,
        frequency: s.frequency,
        semimonthly_pattern: s.semimonthlyPattern,
        anchor_date: s.nextPayday,
        active: true,
      };
      return { id: s.id, insert: values, update: values };
    }),
  );
  return finish(ctx, "income");
}

export async function saveExpenses(raw: ExpensesForm): Promise<ActionResult> {
  const ctx = await begin(expensesSchema, raw);
  if (!ctx.parsed.success) return invalid;
  const { bills, essentials } = ctx.parsed.data as z.output<typeof expensesSchema>;
  const { db, today } = ctx;

  const before = await db.from("bills").select("id, set_aside_cents");
  if (before.error) throw before.error;
  const setAside = new Map(before.data.map((b) => [b.id, b.set_aside_cents]));
  const ids = await sync(
    db,
    "bills",
    bills.map((b) => {
      const values = {
        name: b.name,
        amount_cents: b.amountCents,
        frequency: b.frequency,
        due_day: b.dueDay,
        due_month: b.dueMonth,
        anchor_date: b.anchorDate,
      };
      return { id: b.id, insert: { ...values, set_aside_cents: b.setAsideCents }, update: values };
    }),
  );
  // A yearly bill's set-aside is a balance: changes to an existing one are corrections.
  for (const [i, b] of bills.entries()) {
    const old = setAside.get(ids[i]);
    if (old !== undefined && old !== b.setAsideCents) {
      await correct(db, "bill_set_aside", ids[i], b.setAsideCents, today, "Set during setup");
    }
  }
  await sync(
    db,
    "essentials",
    essentials.map((e) => {
      const values = { name: e.name, monthly_cents: e.monthlyCents };
      return { id: e.id, insert: values, update: values };
    }),
  );
  return finish(ctx, "expenses");
}

export async function saveAccounts(raw: AccountsForm): Promise<ActionResult> {
  const ctx = await begin(accountsSchema, raw);
  if (!ctx.parsed.success) return invalid;
  const { accounts } = ctx.parsed.data as z.output<typeof accountsSchema>;
  const { db, today } = ctx;

  const ids = await sync(
    db,
    "accounts",
    accounts.map((a) => {
      const values = {
        nickname: a.nickname,
        bank: a.bank,
        type: a.type,
        last4: a.last4,
        credit_limit_cents: a.creditLimitCents,
      };
      return { id: a.id, insert: values, update: values };
    }),
  );

  // Cards and lines of credit become (or update) their linked debt (docs/02 step 5).
  const debts = await db.from("debts").select("id, account_id, balance_cents, rank");
  if (debts.error) throw debts.error;
  let nextRank = Math.max(0, ...debts.data.map((d) => d.rank)) + 1;
  for (const [i, a] of accounts.entries()) {
    if (!a.isDebt) continue;
    const linked = debts.data.find((d) => d.account_id === ids[i]);
    const values = {
      name: a.nickname,
      kind: a.type,
      apr_bps: a.aprBps!,
      min_payment_cents: a.minPaymentCents!,
      due_day: a.dueDay!,
    };
    if (linked) {
      const up = await db.from("debts").update(values).eq("id", linked.id);
      if (up.error) throw up.error;
      if (linked.balance_cents !== a.balanceCents) {
        await correct(db, "debt", linked.id, a.balanceCents!, today, "Set during setup");
      }
    } else {
      const ins = await db.from("debts").insert({
        ...values,
        account_id: ids[i],
        balance_cents: a.balanceCents!,
        original_balance_cents: a.balanceCents!,
        rank: nextRank++,
      });
      if (ins.error) throw ins.error;
    }
  }
  return finish(ctx, "accounts");
}

export async function saveDebts(raw: DebtsForm): Promise<ActionResult> {
  const ctx = await begin(debtsSchema, raw);
  if (!ctx.parsed.success) return invalid;
  const { debts } = ctx.parsed.data as z.output<typeof debtsSchema>;
  const { db, today } = ctx;

  const existing = await db.from("debts").select("id, balance_cents, rank");
  if (existing.error) throw existing.error;
  const known = new Map(existing.data.map((d) => [d.id, d]));
  const keep = new Set(debts.map((d) => d.id).filter((id): id is string => !!id && known.has(id)));
  const removed = [...known.keys()].filter((id) => !keep.has(id));
  if (removed.length) {
    const del = await db.from("debts").delete().in("id", removed);
    if (del.error) throw del.error;
  }

  let tempRank = Math.max(0, ...existing.data.map((d) => d.rank)) + 1;
  const order: string[] = [];
  for (const d of debts) {
    const values = { name: d.name, kind: d.kind, apr_bps: d.aprBps, min_payment_cents: d.minPaymentCents, due_day: d.dueDay };
    const old = d.id ? known.get(d.id) : undefined;
    if (old && keep.has(old.id)) {
      const up = await db.from("debts").update(values).eq("id", old.id);
      if (up.error) throw up.error;
      if (old.balance_cents !== d.balanceCents) await correct(db, "debt", old.id, d.balanceCents, today, "Set during setup");
      order.push(old.id);
    } else {
      const ins = await db
        .from("debts")
        .insert({ ...values, balance_cents: d.balanceCents, original_balance_cents: d.balanceCents, rank: tempRank++ })
        .select("id")
        .single();
      if (ins.error) throw ins.error;
      order.push(ins.data.id);
    }
  }
  if (order.length) {
    const r = await db.rpc("reorder_debts", { p_ids: order });
    if (r.error) throw r.error;
  }
  return finish(ctx, "debts");
}

export async function saveStart(raw: StartForm): Promise<ActionResult> {
  const ctx = await begin(startSchema, raw);
  if (!ctx.parsed.success) return invalid;
  const s = ctx.parsed.data as z.output<typeof startSchema>;
  const { db, user, today, profile } = ctx;

  const r = await db
    .from("profiles")
    .update({
      pool_start_cents: s.poolStartCents,
      pond_target_cents: s.pondTargetCents,
      plan_start_date: profile.plan_start_date ?? today,
    })
    .eq("user_id", user.id);
  if (r.error) throw r.error;
  await correct(db, "pond", user.id, s.pondSavedCents, today, "Set during setup");
  return finish({ ...ctx, profile: { ...profile, plan_start_date: profile.plan_start_date ?? today } }, "start");
}
