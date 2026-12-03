import { describe, expect, it } from "vitest";
import { nextMonthInput, planMonth, type PaycheckPlan } from "../index";
import type { EngineInput } from "../types";
import { workedExample } from "./fixtures";

const channels = (p: PaycheckPlan) => [
  p.reserveCents,
  p.topUpCents,
  p.funCents,
  p.pondCents,
  p.extraDebtCents,
  p.savingsCents,
];
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

describe("planMonth — worked example (docs/03), to the cent", () => {
  it("F, R, essentials, required pool start", () => {
    const plan = planMonth(workedExample());
    expect(plan.need.totalCents).toBe(212700);
    expect(plan.reserveBySchedule).toEqual({ job: 53175 });
    expect(plan.requiredPoolStartCents).toBe(98825);
    expect(plan.pool.endCents).toBe(120000);
    expect(plan.pool.lowest).toEqual({ date: "2027-01-05", balanceCents: 21175 });
  });

  it("January with the pond at $0: four pond-filling paychecks + a bonus wave", () => {
    const plan = planMonth(workedExample());
    expect(plan.paychecks.map((p) => `${p.date} ${p.kind} ${channels(p).join("/")}`)).toEqual([
      "2027-01-01 base 53175/0/3365/13460/0/0",
      "2027-01-08 base 53175/0/3365/13460/0/0",
      "2027-01-15 base 53175/0/3365/13460/0/0",
      "2027-01-22 base 53175/0/3365/13460/0/0",
      "2027-01-29 bonus 0/0/0/0/70000/0",
    ]);
    expect(plan.pondEndCents).toBe(53840);
    // Bonus wave goes to the #1 debt (Visa).
    expect(plan.paychecks[4].debtPayments).toEqual([{ debtId: "visa", cents: 70000 }]);
  });

  it("pond full: 531.75 / 84.12 / 50.48 / 33.65 every base paycheck", () => {
    const plan = planMonth(workedExample({ pond: { balanceCents: 100000, targetCents: 100000 } }));
    for (const p of plan.paychecks.filter((x) => x.kind === "base")) {
      expect(channels(p)).toEqual([53175, 0, 3365, 0, 8412, 5048]);
      expect(p.debtPayments).toEqual([{ debtId: "visa", cents: 8412 }]);
      expect(p.savingsTo).toEqual([{ goalId: "general", cents: 5048 }]);
    }
  });

  it("pond is full after 7 full paychecks + 5780 on the 8th (February)", () => {
    const feb = planMonth(
      workedExample({ month: { year: 2027, month: 2 }, pond: { balanceCents: 53840, targetCents: 100000 } }),
    );
    expect(feb.paychecks.map((p) => p.pondCents)).toEqual([13460, 13460, 13460, 5780]);
    expect(channels(feb.paychecks[3])).toEqual([53175, 0, 3365, 5780, 4800, 2880]);
    expect(feb.pondEndCents).toBe(100000);
  });
});

describe("planMonth — rules and edge cases", () => {
  it("bonus rule 'savings' and 'normal'", () => {
    const full = { balanceCents: 100000, targetCents: 100000 };
    const savings = planMonth(workedExample({ pond: full, bonusRule: "savings" })).paychecks[4];
    expect(channels(savings)).toEqual([0, 0, 0, 0, 0, 70000]);
    const normal = planMonth(workedExample({ pond: full, bonusRule: "normal" })).paychecks[4];
    // X = P = 70000 → fun 14000, extra debt 35000, savings 21000
    expect(channels(normal)).toEqual([0, 0, 14000, 0, 35000, 21000]);
  });

  it("no debts: bonus wave goes to savings; base paychecks split 80/20", () => {
    const plan = planMonth(
      workedExample({ debts: [], pond: { balanceCents: 100000, targetCents: 100000 } }),
    );
    expect(plan.paychecks[4].savingsCents).toBe(70000);
    expect(plan.paychecks[0].savingsCents).toBe(plan.paychecks[0].amountCents - plan.paychecks[0].reserveCents - plan.paychecks[0].funCents);
  });

  it("timing gap: top-up takes fun to 0 with a reason", () => {
    const plan = planMonth(
      workedExample({ poolStartCents: 90000, pond: { balanceCents: 100000, targetCents: 100000 } }),
    );
    const jan1 = plan.paychecks[0];
    expect(channels(jan1)).toEqual([53175, 8825, 0, 0, 8000, 0]);
    expect(jan1.warnings).toContainEqual({
      kind: "funPaused",
      billName: "Car loan",
      billDate: "2027-01-05",
      topUpCents: 8825,
    });
    expect(plan.pool.endCents).toBe(98825); // the top-up stays in the pool
  });

  it("paycheck lower than R: shortfall carried to the next base paycheck, with a warning", () => {
    const plan = planMonth(
      workedExample({ paycheckOverrides: [{ date: "2027-01-08", scheduleId: "job", amountCents: 50000 }] }),
    );
    expect(plan.paychecks[1]).toMatchObject({ reserveCents: 50000, funCents: 0, pondCents: 0 });
    expect(plan.paychecks[1].warnings).toContainEqual({
      kind: "paycheckShortfall",
      shortCents: 3175,
      carriedTo: "2027-01-15",
    });
    expect(plan.paychecks[2].reserveCents).toBe(53175 + 3175);
  });

  it("unpaid bill: the next paycheck shows 'Catching up $X for <bill>'", () => {
    const plan = planMonth(
      workedExample({
        poolStartCents: 50000,
        paySchedules: [{ id: "job", amountCents: 150000, frequency: "weekly", anchorDate: "2027-01-02" }],
      }),
    );
    const first = plan.paychecks[0];
    expect(first.warnings).toContainEqual({ kind: "catchingUp", billName: "Rent", cents: 60000 });
    expect(first.catchUpCents).toBe(60000);
    expect(first.reserveCents).toBe(113175);
    expect(plan.unpaidCarryOut).toEqual([]);
  });

  it("essentials short because pay was short → 'Essentials short $X' warning", () => {
    const plan = planMonth(
      workedExample({ paycheckOverrides: [{ date: "2027-01-08", scheduleId: "job", amountCents: 5000 }] }),
    );
    expect(plan.paychecks[1]).toMatchObject({ reserveCents: 5000, essentialsCents: 5000 });
    expect(plan.paychecks[1].warnings).toContainEqual({ kind: "essentialsShort", shortCents: 5000 });
    expect(plan.paychecks[0].warnings.some((w) => w.kind === "essentialsShort")).toBe(false);
  });

  it("essentials short because a catch-up took the whole paycheck", () => {
    const plan = planMonth(
      workedExample({
        poolStartCents: 0,
        paySchedules: [{ id: "job", amountCents: 70000, frequency: "weekly", anchorDate: "2027-01-02" }],
      }),
    );
    expect(plan.paychecks[0].essentialsCents).toBe(0);
    expect(plan.paychecks[0].warnings).toContainEqual({ kind: "essentialsShort", shortCents: 10000 });
  });

  it("month-start warning when the pool starts below requiredPoolStart", () => {
    expect(planMonth(workedExample()).monthWarnings).toEqual([]);
    expect(planMonth(workedExample({ poolStartCents: 90000 })).monthWarnings).toEqual([
      { kind: "poolShort", shortCents: 8825 },
    ]);
  });

  it("warns when the remainder is small (< $50), without changing the split", () => {
    const plan = planMonth(
      workedExample({ paySchedules: [{ id: "job", amountCents: 56000, frequency: "weekly", anchorDate: "2027-01-01" }] }),
    );
    expect(plan.paychecks[0].remainderCents).toBe(56000 - 53175);
    expect(plan.paychecks[0].warnings).toContainEqual({ kind: "smallRemainder" });
  });

  it("yearly bill: its set-aside is part of the reserve but not the pool", () => {
    const input = workedExample();
    input.bills.push({ id: "car-ins", name: "Car insurance", amountCents: 120000, frequency: "yearly", dueDay: 15, dueMonth: 3 });
    const plan = planMonth(input);
    expect(plan.reserveBySchedule.job).toBe(ceilQuarter(212700 + 40000));
    expect(plan.paychecks[0].yearlyCents).toBe(10000);
    expect(plan.requiredPoolStartCents).toBe(98825);
  });
});

function ceilQuarter(n: number) {
  return Math.ceil(n / 4);
}

describe("property: every paycheck's channels add up to its amount exactly", () => {
  // Small deterministic random generator, so failures can be reproduced.
  function rng(seed: number) {
    return () => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return seed / 2147483648;
    };
  }

  it("holds for 300 random months", () => {
    const rand = rng(42);
    const int = (lo: number, hi: number) => lo + Math.floor(rand() * (hi - lo + 1));
    for (let n = 0; n < 300; n++) {
      const freq = (["weekly", "biweekly", "semimonthly", "monthly"] as const)[int(0, 3)];
      const input: EngineInput = workedExample({
        month: { year: 2027, month: int(1, 12) },
        paySchedules: [{ id: "job", amountCents: int(1, 500000), frequency: freq, anchorDate: `2027-01-0${int(1, 7)}` }],
        paycheckOverrides: [],
        pond: { balanceCents: int(0, 100000), targetCents: 100000 },
        poolStartCents: int(0, 300000),
        bonusRule: (["debt", "savings", "normal"] as const)[int(0, 2)],
      });
      input.bills[0].amountCents = int(0, 300000);
      if (rand() < 0.3) input.debts = [];
      const plan = planMonth(input);
      for (const p of plan.paychecks) {
        expect(sum(channels(p)), `case ${n}, ${p.date}`).toBe(p.amountCents);
        for (const c of channels(p)) expect(c).toBeGreaterThanOrEqual(0);
      }
    }
  });
});

describe("month to month", () => {
  it("next month starts with this month's ending pool, pond and unpaid bills", () => {
    const janInput = workedExample({ poolStartCents: 90000 });
    const jan = planMonth(janInput);
    const febInput = nextMonthInput(janInput, jan);
    expect(febInput.month).toEqual({ year: 2027, month: 2 });
    expect(febInput.poolStartCents).toBe(jan.pool.endCents);
    expect(febInput.poolStartCents).toBe(98825);
    expect(febInput.pond.balanceCents).toBe(jan.pondEndCents);
    expect(febInput.unpaidCarryIn).toEqual(jan.unpaidCarryOut);
    expect(janInput.month).toEqual({ year: 2027, month: 1 }); // input not changed
    // Feb 1 2027 is a Monday: rent (110000) is due before the first Friday payday,
    // so February needs 110000 at the start, and January left 98825.
    const feb = planMonth(febInput);
    expect(feb.requiredPoolStartCents).toBe(110000);
    expect(feb.monthWarnings).toEqual([{ kind: "poolShort", shortCents: 11175 }]);
  });

  it("December rolls over to January of the next year", () => {
    const dec = workedExample({ month: { year: 2027, month: 12 } });
    expect(nextMonthInput(dec, planMonth(dec)).month).toEqual({ year: 2028, month: 1 });
  });
});
