import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/db/server";
import { Button } from "@/components/ui/button";
import { signOut } from "./actions";

export const metadata: Metadata = { title: "River" };

// M0 placeholder: proves sign-in works. The real river arrives in M3.
export default function RiverPage() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-6 p-6">
      <h1 className="text-3xl font-semibold">Your river</h1>
      <p className="text-muted-foreground">
        Coming soon: your paycheck plan, shown as a river.
      </p>
      {/* Reading the login cookie happens per request, so it sits behind
          Suspense (required by Next's Cache Components mode). */}
      <Suspense fallback={<p className="text-muted-foreground">Loading…</p>}>
        <SignedInAs />
      </Suspense>
    </main>
  );
}

async function SignedInAs() {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in");

  return (
    <div className="flex flex-col gap-3">
      <p>
        Signed in as <strong data-testid="user-email">{user.email}</strong>
      </p>
      <form action={signOut}>
        <Button type="submit" variant="outline" size="lg" className="h-12 w-full">
          Sign out
        </Button>
      </form>
    </div>
  );
}
