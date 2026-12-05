// Onboarding form validation (docs/02 "Validation rules"), shared by the
// forms (client) and the server actions (which validate again). Form fields
// are strings; the parsed output is integer cents, basis points and numbers.
import { z } from "zod";
import { toCents } from "@/lib/money";

const MAX_CENTS = 100_000_000; // amounts < $1,000,000

function parseAmount(raw: string, ctx: z.RefinementCtx, allowZero: boolean): number | null {
  const s = raw.trim();
  if (s === "") return null;
  let cents: number;
  try {
    cents = toCents(s);
  } catch {
    cents = -1;
  }
  if (cents < 0) {
    ctx.addIssue({ code: "custom", message: "Enter an amount like 12.34" });
    return z.NEVER;
  }
  if (cents === 0 && !allowZero) {
    ctx.addIssue({ code: "custom", message: "Must be more than $0" });
    return z.NEVER;
  }
  if (cents >= MAX_CENTS) {
    ctx.addIssue({ code: "custom", message: "Must be under $1,000,000" });
    return z.NEVER;
  }
  return cents;
}

/** A required dollar amount → cents. */
const amount = (allowZero = false) =>
  z.string().transform((raw, ctx) => {
    const cents = parseAmount(raw, ctx, allowZero);
    if (cents === null) {
      ctx.addIssue({ code: "custom", message: "Enter an amount" });
      return z.NEVER;
    }
    return cents;
  });

/** An optional dollar amount → cents or null. */
const optionalAmount = (allowZero = true) => z.string().transform((raw, ctx) => parseAmount(raw, ctx, allowZero));

/** "19.99" (%) → 1999 basis points, or null when empty. 0–60%. */
const optionalApr = z.string().transform((raw, ctx) => {
  const s = raw.trim().replace(/%$/, "");
  if (s === "") return null;
  let bps = -1;
  try {
    bps = toCents(s); // two decimals of a percent = basis points
  } catch {}
  if (bps < 0 || bps > 6000) {
    ctx.addIssue({ code: "custom", message: "Interest must be 0% to 60%" });
    return z.NEVER;
  }
  return bps;
});

const optionalInt = (min: number, max: number, message: string) =>
  z.string().transform((raw, ctx) => {
    const s = raw.trim();
    if (s === "") return null;
    const n = Number(s);
    if (!Number.isInteger(n) || n < min || n > max) {
      ctx.addIssue({ code: "custom", message });
      return z.NEVER;
    }
    return n;
  });

const DAY_MESSAGE = "Pick a day from 1 to 31";
const optionalDay = optionalInt(1, 31, DAY_MESSAGE);

const isoDate = z.iso.date({ message: "Pick a date" });
const optionalDate = z.union([z.literal("").transform(() => null), isoDate]);

/** Rule 4: never a full account or card number, so no long digit runs in names. */
const noAccountNumbers = (s: string) => !/\d[\d\s-]{6,}\d/.test(s);
const name = (max = 60) =>
  z
    .string()
    .trim()
    .min(1, "Add a name")
    .max(max, `At most ${max} characters`)
    .refine(noAccountNumbers, "Don't enter account or card numbers");

const id = z.uuid().optional();

function require<T>(value: T | null, ctx: z.RefinementCtx, path: (string | number)[], message: string) {
  if (value === null) ctx.addIssue({ code: "custom", path, message });
}

// Step 3 — Income
export const FREQUENCIES = ["weekly", "biweekly", "semimonthly", "monthly"] as const;
export const incomeSchema = z.object({
  schedules: z
    .array(
      z
        .object({
          id,
          name: name(),
          amount: amount(),
          frequency: z.enum(FREQUENCIES),
          semimonthlyPattern: z.union([z.literal(""), z.enum(["1_15", "15_last"])]),
          nextPayday: isoDate,
        })
        .superRefine((s, ctx) => {
          if (s.frequency === "semimonthly" && !s.semimonthlyPattern) {
            ctx.addIssue({ code: "custom", path: ["semimonthlyPattern"], message: "Pick which two days you're paid" });
          }
        })
        .transform(({ amount, semimonthlyPattern, ...s }) => ({
          ...s,
          amountCents: amount,
          semimonthlyPattern: s.frequency === "semimonthly" && semimonthlyPattern ? semimonthlyPattern : null,
        })),
    )
    .max(10),
});

// Step 4 — Fixed expenses + everyday essentials
export const BILL_FREQUENCIES = ["monthly", "weekly", "biweekly", "yearly"] as const;
export const expensesSchema = z.object({
  bills: z
    .array(
      z
        .object({
          id,
          name: name(),
          amount: amount(),
          frequency: z.enum(BILL_FREQUENCIES),
          dueDay: optionalDay,
          dueMonth: optionalInt(1, 12, "Pick the month it's due"),
          anchorDate: optionalDate,
          setAside: optionalAmount(),
        })
        .superRefine((b, ctx) => {
          if (b.frequency === "monthly" || b.frequency === "yearly") require(b.dueDay, ctx, ["dueDay"], DAY_MESSAGE);
          if (b.frequency === "yearly") require(b.dueMonth, ctx, ["dueMonth"], "Pick the month it's due");
          if (b.frequency === "weekly" || b.frequency === "biweekly") {
            require(b.anchorDate, ctx, ["anchorDate"], "When is the next one due?");
          }
        })
        .transform(({ amount, setAside, ...b }) => {
          const yearly = b.frequency === "yearly";
          const dated = b.frequency === "weekly" || b.frequency === "biweekly";
          return {
            id: b.id,
            name: b.name,
            frequency: b.frequency,
            amountCents: amount,
            dueDay: dated ? null : b.dueDay,
            dueMonth: yearly ? b.dueMonth : null,
            anchorDate: dated ? b.anchorDate : null,
            setAsideCents: yearly ? (setAside ?? 0) : 0,
          };
        }),
    )
    .max(50),
  essentials: z
    .array(
      z.object({ id, name: name(), monthly: amount() }).transform(({ monthly, ...e }) => ({ ...e, monthlyCents: monthly })),
    )
    .max(20),
});

// Step 5 — Accounts & cards (cards and lines of credit also become debts)
export const ACCOUNT_TYPES = ["chequing", "savings", "credit_card", "line_of_credit", "cash"] as const;
export const accountsSchema = z.object({
  accounts: z
    .array(
      z
        .object({
          id,
          nickname: name(),
          bank: z.string().trim().max(60).refine(noAccountNumbers, "Don't enter account or card numbers"),
          type: z.enum(ACCOUNT_TYPES),
          last4: z.string().trim().regex(/^(\d{4})?$/, "Only the last 4 digits"),
          balance: optionalAmount(),
          apr: optionalApr,
          creditLimit: optionalAmount(),
          dueDay: optionalDay,
          minPayment: optionalAmount(false),
        })
        .superRefine((a, ctx) => {
          if (a.type !== "credit_card" && a.type !== "line_of_credit") return;
          require(a.balance, ctx, ["balance"], "Enter the balance");
          require(a.apr, ctx, ["apr"], "Enter the interest rate");
          require(a.dueDay, ctx, ["dueDay"], DAY_MESSAGE);
          require(a.minPayment, ctx, ["minPayment"], "Enter the minimum payment");
        })
        .transform((a) => {
          const isDebt = a.type === "credit_card" || a.type === "line_of_credit";
          return {
            id: a.id,
            nickname: a.nickname,
            bank: a.bank || null,
            type: a.type,
            last4: a.last4 || null,
            isDebt,
            balanceCents: isDebt ? a.balance! : null,
            aprBps: isDebt ? a.apr! : null,
            creditLimitCents: isDebt ? a.creditLimit : null,
            dueDay: isDebt ? a.dueDay! : null,
            minPaymentCents: isDebt ? a.minPayment! : null,
          };
        }),
    )
    .max(20),
});

// Step 6 — Debts; the array order is the payoff order (rank 1 first)
export const DEBT_KINDS = ["credit_card", "car_loan", "student_loan", "personal_loan", "line_of_credit", "other"] as const;
export const debtsSchema = z.object({
  debts: z
    .array(
      z
        .object({
          id,
          name: name(),
          kind: z.enum(DEBT_KINDS),
          balance: amount(),
          apr: optionalApr,
          minPayment: amount(),
          dueDay: optionalDay,
        })
        .superRefine((d, ctx) => {
          require(d.apr, ctx, ["apr"], "Enter the interest rate");
          require(d.dueDay, ctx, ["dueDay"], DAY_MESSAGE);
        })
        .transform((d) => ({
          id: d.id,
          name: d.name,
          kind: d.kind,
          balanceCents: d.balance,
          aprBps: d.apr!,
          minPaymentCents: d.minPayment,
          dueDay: d.dueDay!,
        })),
    )
    .max(30),
});

// Step 7 — Starting balance + safety pond
export const startSchema = z
  .object({ chequing: optionalAmount(), poolStart: amount(true), pondSaved: amount(true), pondTarget: amount(true) })
  .transform((s) => ({
    chequingCents: s.chequing,
    poolStartCents: s.poolStart,
    pondSavedCents: s.pondSaved,
    pondTargetCents: s.pondTarget,
  }));

export type IncomeForm = z.input<typeof incomeSchema>;
export type ExpensesForm = z.input<typeof expensesSchema>;
export type AccountsForm = z.input<typeof accountsSchema>;
export type DebtsForm = z.input<typeof debtsSchema>;
export type StartForm = z.input<typeof startSchema>;
