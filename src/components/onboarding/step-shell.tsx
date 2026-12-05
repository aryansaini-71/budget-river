"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { STEPS, type StepSlug } from "@/lib/onboarding/steps";

/** Title, progress, the step's form fields, and Back / Skip / Continue. */
export function StepShell({
  step,
  intro,
  error,
  pending,
  onSubmit,
  submitLabel = "Continue",
  children,
}: {
  step: StepSlug;
  intro: string;
  error?: string | null;
  pending: boolean;
  onSubmit: (e: React.FormEvent<HTMLFormElement>) => void;
  submitLabel?: string;
  children: ReactNode;
}) {
  const s = STEPS[step];
  const total = Object.keys(STEPS).length;
  const index = s.number - 2; // steps 3–7 shown as 1–5
  return (
    <form onSubmit={onSubmit} noValidate className="mx-auto flex w-full max-w-md flex-1 flex-col gap-6 p-6">
      <header className="flex flex-col gap-2">
        <p className="text-sm text-muted-foreground">
          Step {index} of {total}
        </p>
        <div className="h-1.5 w-full rounded-full bg-muted" aria-hidden>
          <div className="h-1.5 rounded-full bg-primary" style={{ width: `${(index / total) * 100}%` }} />
        </div>
        <h1 className="text-2xl font-semibold">{s.title}</h1>
        <p className="text-muted-foreground">{intro}</p>
      </header>

      {children}

      {error ? (
        <p role="alert" className="rounded-md border border-destructive/40 p-3 text-sm text-destructive">
          {error}
        </p>
      ) : null}

      <footer className="mt-auto flex flex-col gap-3 pt-2">
        <Button type="submit" size="lg" className="h-12 w-full" disabled={pending}>
          {pending ? "Saving…" : submitLabel}
        </Button>
        <div className="flex justify-between text-sm">
          {s.back ? (
            <Link href={s.back} className="underline-offset-4 hover:underline">
              Back
            </Link>
          ) : (
            <span />
          )}
          {step !== "start" ? (
            <Link href={s.next} className="text-muted-foreground underline-offset-4 hover:underline">
              Skip for now
            </Link>
          ) : null}
        </div>
      </footer>
    </form>
  );
}

/** A removable card around one row of a list (a paycheck, a bill, a debt…). */
export function RowCard({ title, onRemove, children }: { title: string; onRemove: () => void; children: ReactNode }) {
  return (
    <fieldset className="flex flex-col gap-3 rounded-lg border p-4">
      <div className="flex items-center justify-between gap-2">
        <legend className="font-medium">{title}</legend>
        <button type="button" onClick={onRemove} className="text-sm text-muted-foreground underline-offset-4 hover:underline">
          Remove
        </button>
      </div>
      {children}
    </fieldset>
  );
}
