"use client";

import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import { SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVertical } from "lucide-react";
import { useMemo, type ReactNode } from "react";
import { useFieldArray } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/field";
import { StepShell } from "@/components/onboarding/step-shell";
import { useStepForm } from "@/components/onboarding/use-step-form";
import { formatMonthYear } from "@/lib/dates-format";
import type { EngineInput } from "@/lib/engine";
import { monthlyDebtBudgets, projectDebts, type Projection } from "@/lib/engine/projections";
import { formatCAD, toCents } from "@/lib/money";
import { debtsSchema, type DebtsForm } from "@/lib/onboarding/schemas";
import { saveDebts } from "../actions";

type DebtRow = DebtsForm["debts"][number];
const empty: DebtRow = { name: "", kind: "credit_card", balance: "", apr: "", minPayment: "", dueDay: "" };
const KINDS = {
  credit_card: "Credit card",
  car_loan: "Car loan",
  student_loan: "Student loan",
  personal_loan: "Personal loan",
  line_of_credit: "Line of credit",
  other: "Other",
};
const centsOr = (s: string, fallback: number) => {
  try {
    return toCents(s);
  } catch {
    return fallback;
  }
};

export function DebtsStep({ defaults, input }: { defaults: DebtsForm; input: EngineInput | null }) {
  const { form, onSubmit, pending, error } = useStepForm(debtsSchema, defaults, saveDebts);
  const { fields, append, remove, move, replace } = useFieldArray({ control: form.control, name: "debts" });
  const errors = form.formState.errors.debts;
  const values = form.watch("debts");
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 150, tolerance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    move(
      fields.findIndex((f) => f.id === active.id),
      fields.findIndex((f) => f.id === over.id),
    );
  };
  const sortBy = (key: (d: DebtRow) => number) => replace([...form.getValues("debts")].sort((a, b) => key(a) - key(b)));

  return (
    <StepShell
      step="debts"
      intro="Drag to set the payoff order. Extra money goes to #1 first."
      error={error}
      pending={pending}
      onSubmit={onSubmit}
    >
      {fields.length > 1 ? (
        <div className="flex flex-wrap gap-2">
          <button type="button" className="h-9 rounded-full border px-3 text-sm" onClick={() => sortBy((d) => centsOr(d.balance, Infinity))}>
            Smallest balance first
          </button>
          <button type="button" className="h-9 rounded-full border px-3 text-sm" onClick={() => sortBy((d) => -centsOr(d.apr, -1))}>
            Highest interest first
          </button>
        </div>
      ) : null}

      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
        <SortableContext items={fields.map((f) => f.id)} strategy={verticalListSortingStrategy}>
          {fields.map((f, i) => {
            const e = errors?.[i];
            return (
              <SortableRow key={f.id} id={f.id} rank={i + 1} title={values?.[i]?.name || "Debt"} onRemove={() => remove(i)}>
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Name" error={e?.name?.message}>
                    <Input {...form.register(`debts.${i}.name`)} aria-invalid={!!e?.name} />
                  </Field>
                  <Field label="Type">
                    <Select {...form.register(`debts.${i}.kind`)}>
                      {Object.entries(KINDS).map(([v, label]) => (
                        <option key={v} value={v}>
                          {label}
                        </option>
                      ))}
                    </Select>
                  </Field>
                  <Field label="Balance ($)" error={e?.balance?.message}>
                    <Input {...form.register(`debts.${i}.balance`)} inputMode="decimal" aria-invalid={!!e?.balance} />
                  </Field>
                  <Field label="Interest (APR %)" error={e?.apr?.message}>
                    <Input {...form.register(`debts.${i}.apr`)} inputMode="decimal" aria-invalid={!!e?.apr} />
                  </Field>
                  <Field label="Minimum / month ($)" error={e?.minPayment?.message}>
                    <Input {...form.register(`debts.${i}.minPayment`)} inputMode="decimal" aria-invalid={!!e?.minPayment} />
                  </Field>
                  <Field label="Due day" error={e?.dueDay?.message}>
                    <Input {...form.register(`debts.${i}.dueDay`)} inputMode="numeric" aria-invalid={!!e?.dueDay} />
                  </Field>
                </div>
              </SortableRow>
            );
          })}
        </SortableContext>
      </DndContext>

      <Button type="button" variant="outline" className="h-11" onClick={() => append({ ...empty })}>
        Add a debt
      </Button>

      <Comparison input={input} order={(values ?? []).map((d) => d.id)} />
    </StepShell>
  );
}

function SortableRow({ id, rank, title, onRemove, children }: { id: string; rank: number; title: string; onRemove: () => void; children: ReactNode }) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id });
  return (
    <fieldset
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={`flex flex-col gap-3 rounded-lg border bg-background p-4 ${isDragging ? "relative z-10 shadow-lg" : ""}`}
    >
      <div className="flex items-center gap-2">
        <button
          type="button"
          ref={setActivatorNodeRef}
          {...attributes}
          {...listeners}
          aria-label={`Move ${title} (now #${rank})`}
          className="flex h-11 w-9 touch-none items-center justify-center rounded-md text-muted-foreground"
        >
          <GripVertical className="size-5" />
        </button>
        <legend className="flex-1 font-medium">
          #{rank} {title}
        </legend>
        <button type="button" onClick={onRemove} className="text-sm text-muted-foreground underline-offset-4 hover:underline">
          Remove
        </button>
      </div>
      {children}
    </fieldset>
  );
}

/** Your order vs snowball vs avalanche, from the saved debts (docs/02 step 6). */
function Comparison({ input, order }: { input: EngineInput | null; order: (string | undefined)[] }) {
  const budgets = useMemo(() => (input ? monthlyDebtBudgets(input) : null), [input]);
  const key = order.join(",");
  const results = useMemo(() => {
    if (!input || !budgets) return null;
    const rank = new Map(key.split(",").filter(Boolean).map((id, i) => [id, i + 1]));
    const debts = input.debts.map((d) => ({ ...d, rank: rank.get(d.id) ?? 1000 + d.rank }));
    return {
      "Your order": projectDebts({ ...input, debts }, { order: "ranked", budgets }),
      "Smallest balance first": projectDebts(input, { order: "snowball", budgets }),
      "Highest interest first": projectDebts(input, { order: "avalanche", budgets }),
    } satisfies Record<string, Projection>;
  }, [input, budgets, key]);

  if (!results) {
    return <p className="text-sm text-muted-foreground">Add your income and save your debts to compare payoff orders.</p>;
  }
  return (
    <section className="flex flex-col gap-2 rounded-lg bg-muted p-4 text-sm" aria-live="polite">
      <h2 className="font-semibold">Payoff order compared</h2>
      {Object.entries(results).map(([label, p]) => (
        <p key={label} className="flex flex-col">
          <span className="font-medium">{label}</span>
          <span className="text-muted-foreground">
            {p.debtFreeDate ? `Debt-free ${formatMonthYear(p.debtFreeDate)}` : "Not paid off in 50 years"} · {formatCAD(p.totalInterestCents)} interest
          </span>
        </p>
      ))}
      <p className="text-xs text-muted-foreground">Based on your saved debts. Continue to save changes.</p>
    </section>
  );
}
