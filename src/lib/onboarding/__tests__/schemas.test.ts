import { describe, expect, it } from "vitest";
import { accountsSchema, debtsSchema, expensesSchema, incomeSchema, startSchema } from "../schemas";

const issues = (r: { success: boolean; error?: { issues: { path: PropertyKey[]; message: string }[] } }) =>
  r.success ? [] : r.error!.issues.map((i) => `${i.path.join(".")}: ${i.message}`);

const schedule = { name: "Job", amount: "700", frequency: "weekly", semimonthlyPattern: "", nextPayday: "2027-01-08" };

describe("onboarding validation (docs/02)", () => {
  it("income: dollars become cents; semi-monthly needs its pattern", () => {
    const ok = incomeSchema.parse({ schedules: [{ ...schedule, amount: "$1,234.50" }] });
    expect(ok.schedules[0]).toMatchObject({ amountCents: 123450, frequency: "weekly", semimonthlyPattern: null });
    expect(issues(incomeSchema.safeParse({ schedules: [{ ...schedule, frequency: "semimonthly" }] }))).toEqual([
      "schedules.0.semimonthlyPattern: Pick which two days you're paid",
    ]);
    const semi = incomeSchema.parse({ schedules: [{ ...schedule, frequency: "semimonthly", semimonthlyPattern: "15_last" }] });
    expect(semi.schedules[0].semimonthlyPattern).toBe("15_last");
  });

  it("amounts must be more than $0 and under $1,000,000", () => {
    for (const [amount, message] of [
      ["0", "Must be more than $0"],
      ["1000000", "Must be under $1,000,000"],
      ["12.345", "Enter an amount like 12.34"],
      ["", "Enter an amount"],
      ["-5", "Enter an amount like 12.34"],
    ]) {
      expect(issues(incomeSchema.safeParse({ schedules: [{ ...schedule, amount }] }))).toEqual([`schedules.0.amount: ${message}`]);
    }
  });

  it("bills: monthly needs a due day, yearly a due month, weekly a next due date", () => {
    const bill = { name: "Rent", amount: "1100", frequency: "monthly", dueDay: "", dueMonth: "", anchorDate: "", setAside: "" };
    expect(issues(expensesSchema.safeParse({ bills: [bill], essentials: [] }))).toEqual(["bills.0.dueDay: Pick a day from 1 to 31"]);
    expect(issues(expensesSchema.safeParse({ bills: [{ ...bill, frequency: "yearly", dueDay: "15" }], essentials: [] }))).toEqual([
      "bills.0.dueMonth: Pick the month it's due",
    ]);
    expect(issues(expensesSchema.safeParse({ bills: [{ ...bill, frequency: "weekly" }], essentials: [] }))).toEqual([
      "bills.0.anchorDate: When is the next one due?",
    ]);
    const yearly = expensesSchema.parse({
      bills: [{ ...bill, frequency: "yearly", dueDay: "15", dueMonth: "3", setAside: "400" }],
      essentials: [{ name: "Groceries", monthly: "400" }],
    });
    expect(yearly.bills[0]).toMatchObject({ dueDay: 15, dueMonth: 3, anchorDate: null, setAsideCents: 40000 });
    expect(yearly.essentials[0]).toMatchObject({ monthlyCents: 40000 });
  });

  it("accounts: last 4 digits only, never a full number; cards need their debt details", () => {
    const acct = { nickname: "Visa", bank: "TD", type: "chequing", last4: "", balance: "", apr: "", creditLimit: "", dueDay: "", minPayment: "" };
    expect(issues(accountsSchema.safeParse({ accounts: [{ ...acct, last4: "4520123412341234" }] }))).toEqual([
      "accounts.0.last4: Only the last 4 digits",
    ]);
    expect(issues(accountsSchema.safeParse({ accounts: [{ ...acct, nickname: "Visa 4520 1234 1234 1234" }] }))).toEqual([
      "accounts.0.nickname: Don't enter account or card numbers",
    ]);
    expect(issues(accountsSchema.safeParse({ accounts: [{ ...acct, type: "credit_card" }] }))).toEqual([
      "accounts.0.balance: Enter the balance",
      "accounts.0.apr: Enter the interest rate",
      "accounts.0.dueDay: Pick a day from 1 to 31",
      "accounts.0.minPayment: Enter the minimum payment",
    ]);
    const card = accountsSchema.parse({
      accounts: [{ ...acct, type: "credit_card", last4: "1234", balance: "2500", apr: "20.99", creditLimit: "5000", dueDay: "25", minPayment: "90" }],
    });
    expect(card.accounts[0]).toMatchObject({ last4: "1234", balanceCents: 250000, aprBps: 2099, creditLimitCents: 500000, dueDay: 25, minPaymentCents: 9000 });
  });

  it("debts: APR 0–60%; the list order is the payoff order", () => {
    const debt = { name: "Car", kind: "car_loan", balance: "12000", apr: "6.99", minPayment: "320", dueDay: "5" };
    expect(issues(debtsSchema.safeParse({ debts: [{ ...debt, apr: "61" }] }))).toEqual(["debts.0.apr: Interest must be 0% to 60%"]);
    const out = debtsSchema.parse({ debts: [debt, { ...debt, name: "Visa", kind: "credit_card", apr: "0" }] });
    expect(out.debts.map((d) => [d.name, d.aprBps])).toEqual([["Car", 699], ["Visa", 0]]);
  });

  it("starting balance: zero is fine; chequing is optional", () => {
    expect(startSchema.parse({ chequing: "", poolStart: "0", pondSaved: "0", pondTarget: "1000" })).toEqual({
      chequingCents: null, poolStartCents: 0, pondSavedCents: 0, pondTargetCents: 100000,
    });
  });
});

describe("resumePath", () => {
  it("new users start at income; finished users go to the river", async () => {
    const { resumePath } = await import("../steps");
    expect(resumePath(0)).toBe("/onboarding/income");
    expect(resumePath(5)).toBe("/onboarding/accounts");
    expect(resumePath(8)).toBe("/river");
  });
});
