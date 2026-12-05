"use client";

import { useFieldArray } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/field";
import { RowCard, StepShell } from "@/components/onboarding/step-shell";
import { useStepForm } from "@/components/onboarding/use-step-form";
import { incomeSchema, type IncomeForm } from "@/lib/onboarding/schemas";
import { saveIncome } from "../actions";

const empty: IncomeForm["schedules"][number] = { name: "", amount: "", frequency: "biweekly", semimonthlyPattern: "", nextPayday: "" };

export function IncomeStep({ defaults }: { defaults: IncomeForm }) {
  const start = defaults.schedules.length ? defaults : { schedules: [{ ...empty, name: "Paycheck" }] };
  const { form, onSubmit, pending, error } = useStepForm(incomeSchema, start, saveIncome);
  const { fields, append, remove } = useFieldArray({ control: form.control, name: "schedules" });
  const errors = form.formState.errors.schedules;
  const values = form.watch("schedules");

  return (
    <StepShell step="income" intro="What lands in your account each payday, after tax." error={error} pending={pending} onSubmit={onSubmit}>
      {fields.map((f, i) => (
        <RowCard key={f.id} title={i === 0 ? "Your paycheck" : `Income ${i + 1}`} onRemove={() => remove(i)}>
          <Field label="Name" error={errors?.[i]?.name?.message}>
            <Input {...form.register(`schedules.${i}.name`)} placeholder="e.g. Amazon" aria-invalid={!!errors?.[i]?.name} />
          </Field>
          <Field label="Take-home per paycheck ($)" error={errors?.[i]?.amount?.message}>
            <Input {...form.register(`schedules.${i}.amount`)} inputMode="decimal" placeholder="700.00" aria-invalid={!!errors?.[i]?.amount} />
          </Field>
          <Field label="How often" error={errors?.[i]?.frequency?.message}>
            <Select {...form.register(`schedules.${i}.frequency`)}>
              <option value="weekly">Weekly</option>
              <option value="biweekly">Every 2 weeks</option>
              <option value="semimonthly">Twice a month</option>
              <option value="monthly">Monthly</option>
            </Select>
          </Field>
          {values?.[i]?.frequency === "semimonthly" ? (
            <Field label="Which two days?" error={errors?.[i]?.semimonthlyPattern?.message}>
              <Select {...form.register(`schedules.${i}.semimonthlyPattern`)} aria-invalid={!!errors?.[i]?.semimonthlyPattern}>
                <option value="">Pick one</option>
                <option value="1_15">1st &amp; 15th</option>
                <option value="15_last">15th &amp; last day of the month</option>
              </Select>
            </Field>
          ) : null}
          <Field
            label="Next payday"
            hint={
              values?.[i]?.frequency === "monthly" || values?.[i]?.frequency === "semimonthly"
                ? "Paydays on a weekend are paid the Friday before."
                : undefined
            }
            error={errors?.[i]?.nextPayday?.message}
          >
            <Input type="date" {...form.register(`schedules.${i}.nextPayday`)} aria-invalid={!!errors?.[i]?.nextPayday} />
          </Field>
        </RowCard>
      ))}
      <Button type="button" variant="outline" className="h-11" onClick={() => append({ ...empty })}>
        {fields.length ? "Add another income" : "Add a paycheck"}
      </Button>
    </StepShell>
  );
}
