import "server-only";
// Loads what each onboarding step shows: the user's saved rows turned back
// into form values (dollars as text), plus the numbers a step explains.
import { redirect } from "next/navigation";
import { createClient, getCurrentUser } from "@/lib/db/server";
import { poolTarget, type EngineInput } from "@/lib/engine";
import { toDollarInput } from "@/lib/money";
import { buildEngineInput, type PlanRows } from "@/lib/plan/engine-input";
import { incomeGapCents } from "@/lib/plan/income-gap";
import { loadPlanRows } from "@/lib/plan/recompute";
import { todayIn } from "@/lib/plan/today";
import type { AccountsForm, DebtsForm, ExpensesForm, IncomeForm, StartForm } from "./schemas";

const bps = (n: number | null) => toDollarInput(n); // 1999 bps → "19.99" (%)
const text = (n: number | null) => (n === null ? "" : String(n));

async function load() {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in");
  const db = await createClient();
  const rows = await loadPlanRows(db, user.id);
  const today = todayIn(rows.timezone, new Date());
  const month = { year: Number(today.slice(0, 4)), month: Number(today.slice(5, 7)) };
  return { db, user, rows, today, month };
}

export async function loadIncome(): Promise<IncomeForm> {
  const { rows } = await load();
  return {
    schedules: rows.paySchedules
      .filter((s) => s.active)
      .map((s) => ({
        id: s.id,
        name: s.name,
        amount: toDollarInput(s.amount_cents),
        frequency: s.frequency as IncomeForm["schedules"][number]["frequency"],
        semimonthlyPattern: (s.semimonthly_pattern ?? "") as IncomeForm["schedules"][number]["semimonthlyPattern"],
        nextPayday: s.anchor_date,
      })),
  };
}

export async function loadExpenses(): Promise<ExpensesForm> {
  const { rows } = await load();
  return {
    bills: rows.bills.map((b) => ({
      id: b.id,
      name: b.name,
      amount: toDollarInput(b.amount_cents),
      frequency: b.frequency as ExpensesForm["bills"][number]["frequency"],
      dueDay: text(b.due_day),
      dueMonth: text(b.due_month),
      anchorDate: b.anchor_date ?? "",
      setAside: b.frequency === "yearly" ? toDollarInput(b.set_aside_cents) : "",
    })),
    essentials: rows.essentials.map((e) => ({ id: e.id, name: e.name, monthly: toDollarInput(e.monthly_cents) })),
  };
}

export async function loadAccounts(): Promise<AccountsForm> {
  const { db, rows } = await load();
  const accounts = await db.from("accounts").select("*").eq("archived", false).order("created_at");
  if (accounts.error) throw accounts.error;
  return {
    accounts: accounts.data.map((a) => {
      const debt = rows.debts.find((d) => d.account_id === a.id);
      return {
        id: a.id,
        nickname: a.nickname,
        bank: a.bank ?? "",
        type: a.type as AccountsForm["accounts"][number]["type"],
        last4: a.last4 ?? "",
        balance: toDollarInput(debt?.balance_cents ?? null),
        apr: bps(debt?.apr_bps ?? null),
        creditLimit: toDollarInput(a.credit_limit_cents),
        dueDay: text(debt?.due_day ?? null),
        minPayment: toDollarInput(debt?.min_payment_cents ?? null),
      };
    }),
  };
}

export interface DebtsStep {
  form: DebtsForm;
  /** This month's engine input with the saved debts, for the payoff-order comparison. */
  input: EngineInput | null;
}

export async function loadDebts(): Promise<DebtsStep> {
  const { rows, month } = await load();
  const form: DebtsForm = {
    debts: rows.debts.map((d) => ({
      id: d.id,
      name: d.name,
      kind: d.kind as DebtsForm["debts"][number]["kind"],
      balance: toDollarInput(d.balance_cents),
      apr: bps(d.apr_bps),
      minPayment: toDollarInput(d.min_payment_cents),
      dueDay: String(d.due_day),
    })),
  };
  const hasIncome = rows.paySchedules.some((s) => s.active);
  const input = hasIncome && rows.debts.length ? buildEngineInput(rows, month, carry(rows)) : null;
  return { form, input };
}

export interface StartStep {
  form: StartForm;
  poolTargetCents: number;
  incomeGapCents: number;
  hasIncome: boolean;
}

export async function loadStart(): Promise<StartStep> {
  const { rows, today, month } = await load();
  const input = buildEngineInput(rows, month, { ...carry(rows), planFromDate: rows.profile.plan_start_date ?? today });
  const hasIncome = input.paySchedules.length > 0;
  const target = hasIncome ? poolTarget(input) : 0;
  return {
    form: {
      chequing: "",
      poolStart: toDollarInput(rows.profile.pool_start_cents ?? target),
      pondSaved: toDollarInput(rows.pond.balance_cents),
      pondTarget: toDollarInput(rows.profile.pond_target_cents),
    },
    poolTargetCents: target,
    incomeGapCents: hasIncome ? incomeGapCents(input) : 0,
    hasIncome,
  };
}

const carry = (rows: PlanRows) => ({ poolStartCents: rows.profile.pool_start_cents ?? 0 });
