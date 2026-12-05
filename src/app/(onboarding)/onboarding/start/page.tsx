import type { Metadata } from "next";
import { Suspense } from "react";
import { loadStart } from "@/lib/onboarding/load";
import { StartStep } from "./start-step";

export const metadata: Metadata = { title: "Starting balance" };

export default function StartPage() {
  return (
    <Suspense fallback={<p className="p-6 text-muted-foreground">Loading…</p>}>
      <Start />
    </Suspense>
  );
}

async function Start() {
  const { form, poolTargetCents, incomeGapCents } = await loadStart();
  return <StartStep defaults={form} poolTargetCents={poolTargetCents} incomeGapCents={incomeGapCents} />;
}
