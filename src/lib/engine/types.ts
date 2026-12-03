// Engine input types — mirror the `EngineInput` interface in docs/03.
// All money is integer cents. Dates are "YYYY-MM-DD" strings.
import type { ISODate, YearMonth } from "./dates";
import type { PaycheckOverride, PaySchedule } from "./paydays";

export type BillFrequency = "monthly" | "weekly" | "biweekly" | "yearly";

export interface Bill {
  id: string;
  name: string;
  amountCents: number;
  frequency: BillFrequency;
  dueDay?: number; // monthly + yearly
  dueMonth?: number; // yearly only, 1–12
  anchorDate?: ISODate; // weekly + biweekly only
  setAsideCents?: number; // yearly only, default 0
}

export interface Essential {
  id: string;
  name: string;
  monthlyCents: number;
}

export interface Debt {
  id: string;
  name: string;
  balanceCents: number;
  aprBps: number;
  minPaymentCents: number;
  dueDay: number;
  rank: number;
}

export interface SavingsGoal {
  id: string;
  name: string;
  targetCents: number | null; // null = the default "General savings" goal
  savedCents: number;
  rank: number;
}

export type Channel = "reserve" | "pond" | "extraDebt" | "savings" | "fun";

export interface AllocationOverride {
  paycheckDate: ISODate;
  scheduleId: string;
  channel: Channel;
  amountCents: number;
  absorbFrom: Exclude<Channel, "reserve">;
  note?: string;
}

/** A bill the pool couldn't pay; caught up from the next base paycheck(s). */
export interface UnpaidBill {
  billName: string;
  cents: number;
  date: ISODate; // when it was due
}

export interface EngineInput {
  month: YearMonth;
  paySchedules: PaySchedule[];
  paycheckOverrides: PaycheckOverride[];
  bills: Bill[];
  essentials: Essential[];
  debts: Debt[];
  pond: { balanceCents: number; targetCents: number };
  savingsGoals: SavingsGoal[];
  poolStartCents: number;
  bonusRule: "debt" | "savings" | "normal";
  allocationOverrides: AllocationOverride[];
  unpaidCarryIn?: UnpaidBill[]; // last month's `unpaidCarryOut`
  poolTargetCents?: number; // stored `poolTarget(input)`; computed when not given
  planFromDate?: ISODate; // setup month: plan only from this date (sign-up day) on
}
