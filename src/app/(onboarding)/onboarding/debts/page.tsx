import type { Metadata } from "next";
import { Suspense } from "react";
import { loadDebts } from "@/lib/onboarding/load";
import { DebtsStep } from "./debts-step";

export const metadata: Metadata = { title: "Debts" };

export default function DebtsPage() {
  return (
    <Suspense fallback={<p className="p-6 text-muted-foreground">Loading…</p>}>
      <Debts />
    </Suspense>
  );
}

async function Debts() {
  const { form, input } = await loadDebts();
  return <DebtsStep defaults={form} input={input} />;
}
