import Link from "next/link";
import { formatDay, formatMonthYear } from "@/lib/dates-format";
import { projectDebts } from "@/lib/engine/projections";
import { formatCAD } from "@/lib/money";
import type { SavedPlan } from "@/lib/plan/engine-input";
import { describeMonthWarning, describePaycheckWarning } from "@/lib/plan/warnings";

/** The month plan as a plain list (M2); the river visual replaces it in M3. */
export function PlanList({ saved: { input, plan } }: { saved: SavedPlan }) {
  const debtName = new Map(input.debts.map((d) => [d.id, d.name]));
  const goalName = new Map(input.savingsGoals.map((g) => [g.id, g.name]));
  const scheduleCount = input.paySchedules.length;
  const debtFree = input.debts.some((d) => d.balanceCents > 0) ? projectDebts(input).debtFreeDate : null;

  return (
    <section className="flex flex-col gap-4" data-testid="month-plan">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="text-xl font-semibold">{formatMonthYear(plan.month)}</h2>
        {plan.setupMonth ? <span className="rounded-full bg-muted px-2 py-0.5 text-xs">Setup month</span> : null}
      </div>
      {debtFree ? <p>Debt-free by <strong>{formatMonthYear(debtFree)}</strong></p> : null}
      {plan.monthWarnings.map((w) => (
        <p key={w.kind} className="rounded-md bg-muted p-3 text-sm">
          {describeMonthWarning(w)}
        </p>
      ))}
      {plan.noBasePaychecksLeft ? (
        <p className="text-muted-foreground">No paychecks left this month. Your plan starts with next month&apos;s first paycheck.</p>
      ) : null}
      {scheduleCount === 0 ? (
        <p className="text-muted-foreground">
          Add your income to fill the river. <Link href="/onboarding/income" className="underline">Add income</Link>
        </p>
      ) : null}

      <ol className="flex flex-col gap-3">
        {plan.paychecks.map((p) => (
          <li key={`${p.date}|${p.scheduleId}`} className="flex flex-col gap-2 rounded-lg border p-4">
            <div className="flex items-baseline justify-between gap-2">
              <span className="font-medium">
                {formatDay(p.date)}
                {p.kind === "bonus" ? <span className="ml-2 rounded-full bg-muted px-2 py-0.5 text-xs">Bonus paycheck</span> : null}
              </span>
              <span className="font-semibold">{formatCAD(p.amountCents)}</span>
            </div>
            {p.paidDate !== p.date ? <p className="text-xs text-muted-foreground">Paid {formatDay(p.paidDate)}</p> : null}
            <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 text-sm">
              <Row label="Bills reserve" cents={p.reserveCents} />
              {p.topUpCents > 0 ? <Row label="Extra to bills pool" cents={p.topUpCents} /> : null}
              <Row label="Fun" cents={p.funCents} />
              <Row label="Safety pond" cents={p.pondCents} />
              <Row label="Extra debt" cents={p.extraDebtCents} />
              {p.debtPayments.map((d) => (
                <Row key={d.debtId} label={`→ ${debtName.get(d.debtId) ?? "Debt"}`} cents={d.cents} muted />
              ))}
              <Row label="Savings" cents={p.savingsCents} />
              {p.savingsTo.length > 1
                ? p.savingsTo.map((s) => (
                    <Row key={s.goalId ?? "none"} label={`→ ${(s.goalId && goalName.get(s.goalId)) || "Savings"}`} cents={s.cents} muted />
                  ))
                : null}
            </dl>
            {p.warnings.map((w, i) => (
              <p key={i} className="text-sm text-muted-foreground">
                {describePaycheckWarning(w)}
              </p>
            ))}
          </li>
        ))}
      </ol>
    </section>
  );
}

function Row({ label, cents, muted = false }: { label: string; cents: number; muted?: boolean }) {
  return (
    <>
      <dt className={muted ? "pl-3 text-muted-foreground" : undefined}>{label}</dt>
      <dd className={`text-right tabular-nums ${muted ? "text-muted-foreground" : ""}`}>{formatCAD(cents)}</dd>
    </>
  );
}
