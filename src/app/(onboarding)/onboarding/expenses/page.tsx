import type { Metadata } from "next";
import { Suspense } from "react";
import { loadExpenses } from "@/lib/onboarding/load";
import { ExpensesStep } from "./expenses-step";

export const metadata: Metadata = { title: "Fixed expenses" };

export default function ExpensesPage() {
  return (
    <Suspense fallback={<p className="p-6 text-muted-foreground">Loading…</p>}>
      <Expenses />
    </Suspense>
  );
}

async function Expenses() {
  return <ExpensesStep defaults={await loadExpenses()} />;
}
