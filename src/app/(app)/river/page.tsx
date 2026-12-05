import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { createClient, getCurrentUser } from "@/lib/db/server";
import { Button } from "@/components/ui/button";
import { resumePath } from "@/lib/onboarding/steps";
import type { SavedPlan } from "@/lib/plan/engine-input";
import { recomputeMonthPlan } from "@/lib/plan/recompute";
import { DEFAULT_TIMEZONE, todayIn } from "@/lib/plan/today";
import { PlanList } from "./plan-list";
import { signOut } from "./actions";

export const metadata: Metadata = { title: "River" };

// M2: the month plan as a plain list. The river visual arrives in M3.
export default function RiverPage() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-6 p-6">
      {/* Reading the login cookie happens per request, so it sits behind
          Suspense (required by Next's Cache Components mode). */}
      <Suspense fallback={<p className="text-muted-foreground">Loading…</p>}>
        <River />
      </Suspense>
    </main>
  );
}

async function River() {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in");
  const db = await createClient();
  const profile = await db.from("profiles").select("timezone, onboarding_step, plan_start_date").eq("user_id", user.id).single();
  if (profile.error) throw profile.error;

  let saved: SavedPlan | null = null;
  if (profile.data.plan_start_date) {
    const today = todayIn(profile.data.timezone || DEFAULT_TIMEZONE, new Date());
    const row = await db
      .from("month_plans")
      .select("input_json, output_json")
      .eq("year", Number(today.slice(0, 4)))
      .eq("month", Number(today.slice(5, 7)))
      .maybeSingle();
    if (row.error) throw row.error;
    // A new month (or no plan saved yet): plan it now.
    saved = row.data
      ? ({ input: row.data.input_json, plan: row.data.output_json } as unknown as SavedPlan)
      : await recomputeMonthPlan(db, user.id, new Date());
  }

  return (
    <>
      <h1 className="text-3xl font-semibold">Your river</h1>
      {saved ? (
        <PlanList saved={saved} />
      ) : (
        <div className="flex flex-col gap-3 rounded-lg border p-4">
          <p className="font-medium">Unfinished setup</p>
          <p className="text-muted-foreground">Add your income and bills to fill the river.</p>
          <Button asChild size="lg" className="h-12">
            <Link href={resumePath(profile.data.onboarding_step)}>Set up my plan</Link>
          </Button>
        </div>
      )}
      <div className="mt-auto flex flex-col gap-3">
        <p className="text-sm text-muted-foreground">
          Signed in as <strong data-testid="user-email">{user.email}</strong>
        </p>
        <form action={signOut}>
          <Button type="submit" variant="outline" size="lg" className="h-12 w-full">
            Sign out
          </Button>
        </form>
      </div>
    </>
  );
}
