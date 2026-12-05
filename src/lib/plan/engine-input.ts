// Database rows → engine input, and which months to (re)plan (M2 part C).
// Pure like the engine: no database calls and no clock. The server action
// loads the rows and passes in the month to plan.
import type { Tables } from "@/lib/db/types";
import { nextMonthInput, planMonth, type EngineInput, type MonthPlan, type UnpaidBill } from "@/lib/engine";
import { nextMonth, type ISODate, type YearMonth } from "@/lib/engine/dates";
import type { PaycheckOverride, PaySchedule } from "@/lib/engine/paydays";
import type { AllocationOverride, Bill, BillFrequency, Debt, SavingsGoal } from "@/lib/engine/types";

/** Everything one user's month plan is built from. */
export interface PlanRows {
  profile: Pick<Tables<"profiles">, "pond_target_cents" | "bonus_rule" | "plan_start_date" | "pool_start_cents">;
  paySchedules: Tables<"pay_schedules">[];
  paycheckOverrides: Tables<"paycheck_overrides">[];
  bills: Tables<"bills">[];
  essentials: Tables<"essentials">[];
  debts: Tables<"debts">[];
  savingsGoals: Tables<"savings_goals">[];
  pond: Pick<Tables<"pond">, "balance_cents">;
  allocationOverrides: Tables<"allocation_overrides">[];
}

/** What a month starts with that isn't in the rows: the bills pool and unpaid bills. */
export interface Carry {
  poolStartCents: number;
  unpaidCarryIn?: UnpaidBill[];
  planFromDate?: ISODate; // setup month only
}

/** A month's input and plan, as stored in month_plans (input_json, output_json). */
export interface SavedPlan {
  input: EngineInput;
  plan: MonthPlan;
}

/** Most months planned in one go when months were skipped (no saved plan). */
export const MAX_CHAINED_MONTHS = 24;

export function buildEngineInput(rows: PlanRows, month: YearMonth, carry: Carry): EngineInput {
  const input: EngineInput = {
    month,
    paySchedules: rows.paySchedules.filter((s) => s.active).map(paySchedule),
    paycheckOverrides: rows.paycheckOverrides.map(paycheckOverride),
    bills: rows.bills.map(bill),
    essentials: rows.essentials.map((e) => ({ id: e.id, name: e.name, monthlyCents: e.monthly_cents })),
    debts: rows.debts.map(debt),
    pond: { balanceCents: rows.pond.balance_cents, targetCents: rows.profile.pond_target_cents },
    savingsGoals: rows.savingsGoals.map(savingsGoal),
    poolStartCents: carry.poolStartCents,
    bonusRule: rows.profile.bonus_rule as EngineInput["bonusRule"],
    allocationOverrides: rows.allocationOverrides.map(allocationOverride),
  };
  if (carry.unpaidCarryIn?.length) input.unpaidCarryIn = carry.unpaidCarryIn;
  if (carry.planFromDate) input.planFromDate = carry.planFromDate;
  return input;
}

/**
 * Plans every month from where the saved plans stop up to `target`; the last
 * entry is the target month. `previous` is the latest saved plan before the
 * target month, if any: the month after it starts with its ending pool and
 * unpaid bills. Without one, planning starts in the plan-start month (the
 * setup month) with the onboarding pool. Debts, goals, the pond and yearly
 * set-asides always come from the rows (the real balances).
 */
export function planThrough(rows: PlanRows, target: YearMonth, previous?: SavedPlan): SavedPlan[] {
  const usable = previous && monthIndex(previous.input.month) < monthIndex(target) ? previous : undefined;
  const startDate = rows.profile.plan_start_date;
  let month: YearMonth;
  let carry: Carry;
  if (usable) {
    month = nextMonth(usable.input.month);
    carry = carryFrom(usable);
  } else {
    month = startDate ? monthOf(startDate) : target;
    carry = { poolStartCents: rows.profile.pool_start_cents ?? 0, ...(startDate ? { planFromDate: startDate } : {}) };
  }
  if (monthIndex(month) > monthIndex(target) || monthIndex(target) - monthIndex(month) >= MAX_CHAINED_MONTHS) {
    month = target;
  }

  const out: SavedPlan[] = [];
  for (;;) {
    const input = buildEngineInput(rows, month, carry);
    const plan = planMonth(input);
    out.push({ input, plan });
    if (monthIndex(month) >= monthIndex(target)) return out;
    carry = carryFrom({ input, plan });
    month = nextMonth(month);
  }
}

function carryFrom({ input, plan }: SavedPlan): Carry {
  const next = nextMonthInput(input, plan);
  return { poolStartCents: next.poolStartCents, unpaidCarryIn: next.unpaidCarryIn };
}

const monthIndex = (m: YearMonth) => m.year * 12 + (m.month - 1);
const monthOf = (date: ISODate): YearMonth => ({ year: Number(date.slice(0, 4)), month: Number(date.slice(5, 7)) });

function paySchedule(s: Tables<"pay_schedules">): PaySchedule {
  const out: PaySchedule = {
    id: s.id,
    amountCents: s.amount_cents,
    frequency: s.frequency as PaySchedule["frequency"],
    anchorDate: s.anchor_date,
  };
  if (s.semimonthly_pattern) out.semimonthlyPattern = s.semimonthly_pattern as PaySchedule["semimonthlyPattern"];
  return out;
}

function paycheckOverride(o: Tables<"paycheck_overrides">): PaycheckOverride {
  const out: PaycheckOverride = { date: o.pay_date, scheduleId: o.schedule_id };
  if (o.amount_cents !== null) out.amountCents = o.amount_cents;
  if (o.new_date !== null) out.newDate = o.new_date;
  return out;
}

function bill(b: Tables<"bills">): Bill {
  const frequency = b.frequency as BillFrequency;
  const out: Bill = { id: b.id, name: b.name, amountCents: b.amount_cents, frequency };
  if (b.due_day !== null) out.dueDay = b.due_day;
  if (b.due_month !== null) out.dueMonth = b.due_month;
  if (b.anchor_date !== null) out.anchorDate = b.anchor_date;
  if (frequency === "yearly") out.setAsideCents = b.set_aside_cents;
  return out;
}

function debt(d: Tables<"debts">): Debt {
  return {
    id: d.id,
    name: d.name,
    balanceCents: d.balance_cents,
    aprBps: d.apr_bps,
    minPaymentCents: d.min_payment_cents,
    dueDay: d.due_day,
    rank: d.rank,
  };
}

function savingsGoal(g: Tables<"savings_goals">): SavingsGoal {
  return { id: g.id, name: g.name, targetCents: g.target_cents, savedCents: g.saved_cents, rank: g.rank };
}

function allocationOverride(o: Tables<"allocation_overrides">): AllocationOverride {
  const out: AllocationOverride = {
    paycheckDate: o.pay_date,
    scheduleId: o.schedule_id,
    channel: o.channel as AllocationOverride["channel"],
    amountCents: o.amount_cents,
    absorbFrom: o.absorb_from as AllocationOverride["absorbFrom"],
  };
  if (o.note !== null) out.note = o.note;
  return out;
}
