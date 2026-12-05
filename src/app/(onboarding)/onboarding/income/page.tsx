import type { Metadata } from "next";
import { Suspense } from "react";
import { loadIncome } from "@/lib/onboarding/load";
import { IncomeStep } from "./income-step";

export const metadata: Metadata = { title: "Income" };

export default function IncomePage() {
  return (
    <Suspense fallback={<p className="p-6 text-muted-foreground">Loading…</p>}>
      <Income />
    </Suspense>
  );
}

async function Income() {
  return <IncomeStep defaults={await loadIncome()} />;
}
