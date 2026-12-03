import { describe, expect, it } from "vitest";
import { planMonth, type PaycheckPlan } from "../index";
import type { AllocationOverride } from "../types";
import { workedExample } from "./fixtures";

const channels = (p: PaycheckPlan) => [p.reserveCents, p.topUpCents, p.funCents, p.pondCents, p.extraDebtCents, p.savingsCents];
const pondFull = { balanceCents: 100000, targetCents: 100000 };
const jan1 = (o: Partial<AllocationOverride>): AllocationOverride => ({
  paycheckDate: "2027-01-01",
  scheduleId: "job",
  channel: "fun",
  amountCents: 0,
  absorbFrom: "fun",
  ...o,
});
const withOverrides = (allocationOverrides: AllocationOverride[], o = {}) =>
  planMonth(workedExample({ pond: pondFull, allocationOverrides, ...o }));

describe("allocation overrides (docs/03 'Overrides')", () => {
  it("sets a channel to an exact amount; the difference comes from absorbFrom; the note is kept", () => {
    const plan = withOverrides([jan1({ channel: "fun", amountCents: 5000, absorbFrom: "savings", note: "birthday gift for mom" })]);
    expect(channels(plan.paychecks[0])).toEqual([53175, 0, 5000, 0, 8412, 3413]);
    expect(plan.paychecks[0].savingsTo).toEqual([{ goalId: "general", cents: 3413 }]);
    expect(plan.paychecks[0].overrides).toEqual([
      expect.objectContaining({ channel: "fun", amountCents: 5000, note: "birthday gift for mom" }),
    ]);
    expect(channels(plan.paychecks[1])).toEqual([53175, 0, 3365, 0, 8412, 5048]); // other paychecks untouched
  });

  it("lowering a channel gives the difference to absorbFrom (and it's routed: extra debt → Visa)", () => {
    const plan = withOverrides([jan1({ channel: "savings", amountCents: 0, absorbFrom: "extraDebt" })]);
    expect(channels(plan.paychecks[0])).toEqual([53175, 0, 3365, 0, 13460, 0]);
    expect(plan.paychecks[0].debtPayments).toEqual([{ debtId: "visa", cents: 13460 }]);
  });

  it("impossible override: kept, absorbing channel capped at 0, warning on the paycheck", () => {
    const plan = withOverrides([jan1({ channel: "fun", amountCents: 10000, absorbFrom: "savings", note: "concert" })]);
    expect(channels(plan.paychecks[0])).toEqual([53175, 0, 8413, 0, 8412, 0]);
    expect(plan.paychecks[0].warnings).toContainEqual({
      kind: "overrideCapped",
      channel: "fun",
      wantedCents: 10000,
      appliedCents: 8413,
      note: "concert",
    });
  });

  it("raising the reserve: the extra goes to the pool, taken from absorbFrom", () => {
    const plan = withOverrides([jan1({ channel: "reserve", amountCents: 55000, absorbFrom: "extraDebt" })]);
    expect(channels(plan.paychecks[0])).toEqual([55000, 0, 3365, 0, 6587, 5048]);
    expect(plan.pool.endCents).toBe(142000 + 1825);
  });

  it("lowering the reserve below R re-runs Step 4: top-ups, then dry-channel warnings", () => {
    const plan = withOverrides([jan1({ channel: "reserve", amountCents: 10000, absorbFrom: "savings" })], {
      poolStartCents: 98825,
      poolTargetCents: 98825,
    });
    const p = plan.paychecks[0];
    expect(p.reserveCents).toBe(10000);
    expect(p.topUpCents).toBe(16825); // Jan 1 rent gap 11175 + Jan 5 car loan 5650, all of X
    expect(plan.pool.dryWarnings).toEqual([{ date: "2027-01-05", billName: "Car loan", shortCents: 26350 }]);
    expect(plan.paychecks[1].catchUpCents).toBe(26350);
    expect(channels(p).reduce((a, b) => a + b, 0)).toBe(70000);
  });

  it("the reserve can't go below catch-up + essentials + yearly (capped, with a warning)", () => {
    const plan = withOverrides([jan1({ channel: "reserve", amountCents: 5000, absorbFrom: "savings" })]);
    expect(plan.paychecks[0].reserveCents).toBe(10000);
    expect(plan.paychecks[0].warnings).toContainEqual(
      expect.objectContaining({ kind: "overrideCapped", channel: "reserve", wantedCents: 5000, appliedCents: 10000 }),
    );
  });

  it("an override whose paycheck no longer exists is kept and reported, never dropped", () => {
    const o = jan1({ paycheckDate: "2027-01-02", channel: "fun", amountCents: 1 });
    expect(withOverrides([o]).unmatchedOverrides).toEqual([o]);
  });

  it("property: with random overrides, channels still add up to P and none is negative", () => {
    let seed = 7;
    const rand = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
    const ch = ["reserve", "pond", "extraDebt", "savings", "fun"] as const;
    const ab = ["fun", "savings", "extraDebt", "pond"] as const;
    for (let n = 0; n < 200; n++) {
      const overrides = ["2027-01-01", "2027-01-08", "2027-01-15", "2027-01-29"].map((d) =>
        jan1({
          paycheckDate: d,
          channel: ch[Math.floor(rand() * 5)],
          absorbFrom: ab[Math.floor(rand() * 4)],
          amountCents: Math.floor(rand() * 80000),
        }),
      );
      const plan = planMonth(
        workedExample({ allocationOverrides: overrides, poolStartCents: Math.floor(rand() * 200000) }),
      );
      for (const p of plan.paychecks) {
        expect(channels(p).reduce((a, b) => a + b, 0), `case ${n} ${p.date}`).toBe(p.amountCents);
        for (const c of channels(p)) expect(c, `case ${n} ${p.date}`).toBeGreaterThanOrEqual(0);
      }
    }
  });
});
