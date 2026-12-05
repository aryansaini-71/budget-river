"use client";

import { useFieldArray } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/field";
import { RowCard, StepShell } from "@/components/onboarding/step-shell";
import { useStepForm } from "@/components/onboarding/use-step-form";
import { accountsSchema, type AccountsForm } from "@/lib/onboarding/schemas";
import { saveAccounts } from "../actions";

const empty: AccountsForm["accounts"][number] = {
  nickname: "", bank: "", type: "chequing", last4: "", balance: "", apr: "", creditLimit: "", dueDay: "", minPayment: "",
};
const TYPES = { chequing: "Chequing", savings: "Savings", credit_card: "Credit card", line_of_credit: "Line of credit", cash: "Cash" };

export function AccountsStep({ defaults }: { defaults: AccountsForm }) {
  const { form, onSubmit, pending, error } = useStepForm(accountsSchema, defaults, saveAccounts);
  const { fields, append, remove } = useFieldArray({ control: form.control, name: "accounts" });
  const errors = form.formState.errors.accounts;
  const values = form.watch("accounts");

  return (
    <StepShell
      step="accounts"
      intro="Where your money sits. Credit cards and lines of credit become debts in the next step, so you only enter them once."
      error={error}
      pending={pending}
      onSubmit={onSubmit}
    >
      <p className="rounded-md bg-muted p-3 text-sm">We never ask for full account or card numbers. The last 4 digits are enough to tell cards apart.</p>
      {fields.map((f, i) => {
        const e = errors?.[i];
        const type = values?.[i]?.type;
        const isDebt = type === "credit_card" || type === "line_of_credit";
        return (
          <RowCard key={f.id} title={values?.[i]?.nickname || "Account"} onRemove={() => remove(i)}>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Nickname" error={e?.nickname?.message}>
                <Input {...form.register(`accounts.${i}.nickname`)} placeholder="e.g. Visa" aria-invalid={!!e?.nickname} />
              </Field>
              <Field label="Bank" error={e?.bank?.message}>
                <Input {...form.register(`accounts.${i}.bank`)} placeholder="optional" />
              </Field>
              <Field label="Type">
                <Select {...form.register(`accounts.${i}.type`)}>
                  {Object.entries(TYPES).map(([v, label]) => (
                    <option key={v} value={v}>
                      {label}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Last 4 digits" error={e?.last4?.message}>
                <Input {...form.register(`accounts.${i}.last4`)} inputMode="numeric" maxLength={4} placeholder="optional" aria-invalid={!!e?.last4} />
              </Field>
            </div>
            {isDebt ? (
              <div className="grid grid-cols-2 gap-3 border-t pt-3">
                <Field label="Balance owed ($)" error={e?.balance?.message}>
                  <Input {...form.register(`accounts.${i}.balance`)} inputMode="decimal" aria-invalid={!!e?.balance} />
                </Field>
                <Field label="Interest (APR %)" error={e?.apr?.message}>
                  <Input {...form.register(`accounts.${i}.apr`)} inputMode="decimal" placeholder="20.99" aria-invalid={!!e?.apr} />
                </Field>
                <Field label="Credit limit ($)" error={e?.creditLimit?.message}>
                  <Input {...form.register(`accounts.${i}.creditLimit`)} inputMode="decimal" placeholder="optional" />
                </Field>
                <Field label="Payment due day" error={e?.dueDay?.message}>
                  <Input {...form.register(`accounts.${i}.dueDay`)} inputMode="numeric" aria-invalid={!!e?.dueDay} />
                </Field>
                <Field label="Minimum payment ($)" error={e?.minPayment?.message} className="col-span-2">
                  <Input {...form.register(`accounts.${i}.minPayment`)} inputMode="decimal" aria-invalid={!!e?.minPayment} />
                </Field>
              </div>
            ) : null}
          </RowCard>
        );
      })}
      <Button type="button" variant="outline" className="h-11" onClick={() => append({ ...empty })}>
        Add an account or card
      </Button>
    </StepShell>
  );
}
