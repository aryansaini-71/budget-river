import type { Metadata } from "next";
import { Suspense } from "react";
import { loadAccounts } from "@/lib/onboarding/load";
import { AccountsStep } from "./accounts-step";

export const metadata: Metadata = { title: "Accounts & cards" };

export default function AccountsPage() {
  return (
    <Suspense fallback={<p className="p-6 text-muted-foreground">Loading…</p>}>
      <Accounts />
    </Suspense>
  );
}

async function Accounts() {
  return <AccountsStep defaults={await loadAccounts()} />;
}
