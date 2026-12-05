"use client";

import { Field, Input } from "@/components/ui/field";
import { StepShell } from "@/components/onboarding/step-shell";
import { useStepForm } from "@/components/onboarding/use-step-form";
import { formatCAD, toCents, toDollarInput } from "@/lib/money";
import { startSchema, type StartForm } from "@/lib/onboarding/schemas";
import { saveStart } from "../actions";

export function StartStep({
  defaults,
  poolTargetCents,
  incomeGapCents,
}: {
  defaults: StartForm;
  poolTargetCents: number;
  incomeGapCents: number;
}) {
  const { form, onSubmit, pending, error } = useStepForm(startSchema, defaults, saveStart);
  const e = form.formState.errors;
  const chequing = form.register("chequing", {
    // Pre-fill the bills pool with min(chequing, pool target) until the user edits it (docs/02 step 7).
    onChange: (event: React.ChangeEvent<HTMLInputElement>) => {
      if (form.getFieldState("poolStart").isDirty) return;
      try {
        const cents = toCents(event.target.value);
        if (cents >= 0) form.setValue("poolStart", toDollarInput(Math.min(cents, poolTargetCents)));
      } catch {}
    },
  });

  return (
    <StepShell step="start" intro="Where you're starting from today." error={error} pending={pending} onSubmit={onSubmit} submitLabel="See my plan">
      {incomeGapCents > 0 ? (
        <p role="alert" className="rounded-md border border-destructive/40 p-3 text-sm">
          Your bills are bigger than your income by {formatCAD(incomeGapCents)}/month. Your plan will still show, with a dry channel where the money runs out.
        </p>
      ) : null}
      <Field label="How much is in your chequing right now? ($)" hint="Just for context; we don't store it." error={e.chequing?.message}>
        <Input {...chequing} inputMode="decimal" />
      </Field>
      <Field
        label="How much of that is already set aside for upcoming bills? ($)"
        hint={poolTargetCents > 0 ? `Keep about ${formatCAD(poolTargetCents)} set aside for bills. Each month builds toward it if you're short.` : undefined}
        error={e.poolStart?.message}
      >
        <Input {...form.register("poolStart")} inputMode="decimal" aria-invalid={!!e.poolStart} />
      </Field>
      <section className="flex flex-col gap-3 border-t pt-4">
        <h2 className="text-lg font-semibold">Safety pond</h2>
        <p className="text-sm text-muted-foreground">Emergency savings, so a surprise doesn&apos;t land on a credit card.</p>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Already saved ($)" error={e.pondSaved?.message}>
            <Input {...form.register("pondSaved")} inputMode="decimal" aria-invalid={!!e.pondSaved} />
          </Field>
          <Field label="Target ($)" error={e.pondTarget?.message}>
            <Input {...form.register("pondTarget")} inputMode="decimal" aria-invalid={!!e.pondTarget} />
          </Field>
        </div>
      </section>
    </StepShell>
  );
}
