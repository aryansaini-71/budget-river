import { Suspense } from "react";
import { redirect } from "next/navigation";
import { createClient, getCurrentUser } from "@/lib/db/server";
import { resumePath } from "@/lib/onboarding/steps";

/** /onboarding: continue where the user left off. */
export default function OnboardingPage() {
  return (
    <Suspense fallback={<p className="p-6 text-muted-foreground">Loading…</p>}>
      <Resume />
    </Suspense>
  );
}

async function Resume() {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in");
  const db = await createClient();
  const profile = await db.from("profiles").select("onboarding_step").eq("user_id", user.id).single();
  redirect(resumePath(profile.data?.onboarding_step ?? 0));
  return null;
}
