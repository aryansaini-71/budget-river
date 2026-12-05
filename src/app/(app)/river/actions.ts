"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient, getCurrentUser } from "@/lib/db/server";
import { recomputeMonthPlan } from "@/lib/plan/recompute";

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/sign-in");
}

/** Re-run the engine for this month and save it (after any change to the plan's inputs). */
export async function refreshPlan() {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in");
  await recomputeMonthPlan(await createClient(), user.id, new Date());
  revalidatePath("/river");
}
