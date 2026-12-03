import type { Metadata } from "next";
import { SignInForm } from "./sign-in-form";

export const metadata: Metadata = { title: "Sign in" };

export default function SignInPage() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-6 p-6">
      <div className="flex flex-col gap-2">
        <h1 className="text-3xl font-semibold">Sign in</h1>
        <p className="text-muted-foreground">
          No password needed. We&apos;ll email you a link.
        </p>
      </div>
      <SignInForm />
    </main>
  );
}
