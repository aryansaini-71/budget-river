import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, TablesInsert } from "@/lib/db/types";
import { planThrough, type PlanRows, type SavedPlan } from "./engine-input";
import { DEFAULT_TIMEZONE, todayIn } from "./today";

/** Stored with each month plan; bump when the engine's rules change (docs/03). */
export const ENGINE_VERSION = "2026-12-04";

type Db = SupabaseClient<Database>;
type JsonValue = TablesInsert<"month_plans">["input_json"];

/**
 * Recompute the signed-in user's current month plan and save it to
 * month_plans (docs/07: after any change to income, bills, debts or
 * overrides). Months skipped since the last saved plan are planned too and
 * saved as complete. RLS scopes every query to the user.
 */
export async function recomputeMonthPlan(supabase: Db, userId: string, now: Date): Promise<SavedPlan> {
  const rows = await loadPlanRows(supabase, userId);
  const today = todayIn(rows.timezone, now);
  const target = { year: Number(today.slice(0, 4)), month: Number(today.slice(5, 7)) };

  const prev = await supabase
    .from("month_plans")
    .select("input_json, output_json")
    .or(`year.lt.${target.year},and(year.eq.${target.year},month.lt.${target.month})`)
    .order("year", { ascending: false })
    .order("month", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (prev.error) throw prev.error;
  const previous = prev.data
    ? ({ input: prev.data.input_json, plan: prev.data.output_json } as unknown as SavedPlan)
    : undefined;

  const plans = planThrough(rows, target, previous);
  const last = plans.length - 1;
  const { error } = await supabase.from("month_plans").upsert(
    plans.map((p, i) => ({
      user_id: userId,
      year: p.input.month.year,
      month: p.input.month.month,
      engine_version: ENGINE_VERSION,
      input_json: p.input as unknown as JsonValue,
      output_json: p.plan as unknown as JsonValue,
      status: i === last ? "active" : "complete",
    })),
    { onConflict: "user_id,year,month" },
  );
  if (error) throw error;
  // Months that have ended are frozen (docs/06).
  const freeze = await supabase
    .from("month_plans")
    .update({ status: "complete" })
    .eq("status", "active")
    .or(`year.lt.${target.year},and(year.eq.${target.year},month.lt.${target.month})`);
  if (freeze.error) throw freeze.error;
  return plans[last];
}

export async function loadPlanRows(supabase: Db, userId: string): Promise<PlanRows & { timezone: string }> {
  const [profile, paySchedules, paycheckOverrides, bills, essentials, debts, savingsGoals, pond, allocationOverrides] =
    await Promise.all([
      supabase
        .from("profiles")
        .select("pond_target_cents, bonus_rule, plan_start_date, pool_start_cents, timezone")
        .eq("user_id", userId)
        .single(),
      supabase.from("pay_schedules").select("*").order("created_at"),
      supabase.from("paycheck_overrides").select("*").order("pay_date"),
      supabase.from("bills").select("*").order("created_at"),
      supabase.from("essentials").select("*").order("created_at"),
      supabase.from("debts").select("*").order("rank"),
      supabase.from("savings_goals").select("*").order("rank"),
      supabase.from("pond").select("balance_cents").eq("user_id", userId).single(),
      supabase.from("allocation_overrides").select("*").order("created_at"),
    ]);
  for (const r of [profile, paySchedules, paycheckOverrides, bills, essentials, debts, savingsGoals, pond, allocationOverrides]) {
    if (r.error) throw r.error;
  }
  const { timezone, ...profileRow } = profile.data!;
  return {
    timezone: timezone || DEFAULT_TIMEZONE,
    profile: profileRow,
    paySchedules: paySchedules.data!,
    paycheckOverrides: paycheckOverrides.data!,
    bills: bills.data!,
    essentials: essentials.data!,
    debts: debts.data!,
    savingsGoals: savingsGoals.data!,
    pond: pond.data!,
    allocationOverrides: allocationOverrides.data!,
  };
}
