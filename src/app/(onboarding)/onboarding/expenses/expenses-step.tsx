"use client";

import { useFieldArray } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/field";
import { RowCard, StepShell } from "@/components/onboarding/step-shell";
import { useStepForm } from "@/components/onboarding/use-step-form";
import { expensesSchema, type ExpensesForm } from "@/lib/onboarding/schemas";
import { saveExpenses } from "../actions";

type BillRow = ExpensesForm["bills"][number];
const bill = (name = ""): BillRow => ({ name, amount: "", frequency: "monthly", dueDay: "", dueMonth: "", anchorDate: "", setAside: "" });
const QUICK_ADD = ["Rent", "Phone", "Internet", "Insurance", "Gym", "Transit pass", "Streaming"];
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

export function ExpensesStep({ defaults }: { defaults: ExpensesForm }) {
  const { form, onSubmit, pending, error } = useStepForm(expensesSchema, defaults, saveExpenses);
  const bills = useFieldArray({ control: form.control, name: "bills" });
  const essentials = useFieldArray({ control: form.control, name: "essentials" });
  const errors = form.formState.errors;
  const values = form.watch("bills");
  const used = new Set(values?.map((b) => b.name));

  return (
    <StepShell step="expenses" intro="Bills with a due date, then everyday essentials." error={error} pending={pending} onSubmit={onSubmit}>
      <section className="flex flex-col gap-4">
        <h2 className="text-lg font-semibold">Bills</h2>
        <div className="flex flex-wrap gap-2">
          {QUICK_ADD.filter((n) => !used.has(n)).map((n) => (
            <button key={n} type="button" onClick={() => bills.append(bill(n))} className="h-9 rounded-full border px-3 text-sm">
              + {n}
            </button>
          ))}
        </div>
        {bills.fields.map((f, i) => {
          const e = errors.bills?.[i];
          const frequency = values?.[i]?.frequency;
          return (
            <RowCard key={f.id} title={values?.[i]?.name || "Bill"} onRemove={() => bills.remove(i)}>
              <Field label="Name" error={e?.name?.message}>
                <Input {...form.register(`bills.${i}.name`)} aria-invalid={!!e?.name} />
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Amount ($)" error={e?.amount?.message}>
                  <Input {...form.register(`bills.${i}.amount`)} inputMode="decimal" aria-invalid={!!e?.amount} />
                </Field>
                <Field label="How often" error={e?.frequency?.message}>
                  <Select {...form.register(`bills.${i}.frequency`)}>
                    <option value="monthly">Monthly</option>
                    <option value="weekly">Weekly</option>
                    <option value="biweekly">Every 2 weeks</option>
                    <option value="yearly">Yearly</option>
                  </Select>
                </Field>
              </div>
              {frequency === "weekly" || frequency === "biweekly" ? (
                <Field label="When is the next one due?" error={e?.anchorDate?.message}>
                  <Input type="date" {...form.register(`bills.${i}.anchorDate`)} aria-invalid={!!e?.anchorDate} />
                </Field>
              ) : (
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Due day (1–31)" error={e?.dueDay?.message}>
                    <Input {...form.register(`bills.${i}.dueDay`)} inputMode="numeric" aria-invalid={!!e?.dueDay} />
                  </Field>
                  {frequency === "yearly" ? (
                    <Field label="Due month" error={e?.dueMonth?.message}>
                      <Select {...form.register(`bills.${i}.dueMonth`)} aria-invalid={!!e?.dueMonth}>
                        <option value="">Pick one</option>
                        {MONTHS.map((m, k) => (
                          <option key={m} value={String(k + 1)}>
                            {m}
                          </option>
                        ))}
                      </Select>
                    </Field>
                  ) : null}
                </div>
              )}
              {frequency === "yearly" ? (
                <Field label="Saved anything toward it already? ($)" error={e?.setAside?.message}>
                  <Input {...form.register(`bills.${i}.setAside`)} inputMode="decimal" placeholder="0" />
                </Field>
              ) : null}
            </RowCard>
          );
        })}
        <Button type="button" variant="outline" className="h-11" onClick={() => bills.append(bill())}>
          Add a bill
        </Button>
      </section>

      <section className="flex flex-col gap-4">
        <h2 className="text-lg font-semibold">Everyday essentials</h2>
        <p className="text-sm text-muted-foreground">Groceries, gas, transit, pharmacy: one monthly estimate each. We spread them over your paychecks.</p>
        {essentials.fields.map((f, i) => {
          const e = errors.essentials?.[i];
          return (
            <RowCard key={f.id} title={form.watch(`essentials.${i}.name`) || "Essential"} onRemove={() => essentials.remove(i)}>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Name" error={e?.name?.message}>
                  <Input {...form.register(`essentials.${i}.name`)} aria-invalid={!!e?.name} />
                </Field>
                <Field label="Per month ($)" error={e?.monthly?.message}>
                  <Input {...form.register(`essentials.${i}.monthly`)} inputMode="decimal" aria-invalid={!!e?.monthly} />
                </Field>
              </div>
            </RowCard>
          );
        })}
        <Button type="button" variant="outline" className="h-11" onClick={() => essentials.append({ name: essentials.fields.length ? "" : "Groceries", monthly: "" })}>
          Add an essential
        </Button>
      </section>
    </StepShell>
  );
}
