import { describe, expect, it } from "vitest";
import { workedExample } from "@/lib/engine/__tests__/fixtures";
import { incomeGapCents, monthlyIncomeCents } from "../income-gap";

describe("bills bigger than income (docs/02 validation)", () => {
  it("monthly income: weekly × 52/12, biweekly × 26/12, semi-monthly × 2, monthly × 1", () => {
    expect(
      monthlyIncomeCents([
        { id: "w", amountCents: 70000, frequency: "weekly", anchorDate: "2027-01-01" },
        { id: "b", amountCents: 120000, frequency: "biweekly", anchorDate: "2027-01-01" },
        { id: "s", amountCents: 100000, frequency: "semimonthly", anchorDate: "2027-01-01" },
        { id: "m", amountCents: 50000, frequency: "monthly", anchorDate: "2027-01-01" },
      ]),
    ).toBe(303333 + 260000 + 200000 + 50000);
  });

  it("0 when income covers the fixed need; the difference when it doesn't", () => {
    expect(incomeGapCents(workedExample())).toBe(0);
    const small = workedExample({ paySchedules: [{ id: "job", amountCents: 30000, frequency: "weekly", anchorDate: "2027-01-01" }] });
    // F = 110000 + 1700 + 6000 + 14000 + 40000 + 32000 + 9000 = 212700; income = 30000 × 52 / 12 = 130000
    expect(incomeGapCents(small)).toBe(212700 - 130000);
  });
});
