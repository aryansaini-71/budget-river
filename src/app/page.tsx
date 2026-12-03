import Link from "next/link";
import { Button } from "@/components/ui/button";

// M0 placeholder home page. The real landing page comes in M6.
export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-6 p-6">
      <h1 className="text-4xl font-semibold tracking-tight">Budget River</h1>
      <p className="text-lg text-muted-foreground">
        Every paycheck, split into a clear plan: bills, debt, savings and fun.
      </p>
      <Button asChild size="lg" className="h-12">
        <Link href="/sign-in">Sign in</Link>
      </Button>
    </main>
  );
}
