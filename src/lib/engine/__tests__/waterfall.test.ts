import { describe, expect, it } from "vitest";
import { routeExtraDebt, routeSavings, splitRemainder, takeTopUp } from "../waterfall";

describe("Step 5 — split the remainder X", () => {
  it("pond filling: fun 20%, the rest to the pond (worked example)", () => {
    expect(splitRemainder(16825, { pondRoomCents: 100000, hasDebt: true })).toEqual({
      funCents: 3365,
      pondCents: 13460,
      extraDebtCents: 0,
      savingsCents: 0,
    });
  });

  it("pond full: 20 / 50 / 30 → 3365 / 8412 / 5048 (worked example)", () => {
    expect(splitRemainder(16825, { pondRoomCents: 0, hasDebt: true })).toEqual({
      funCents: 3365,
      pondCents: 0,
      extraDebtCents: 8412,
      savingsCents: 5048,
    });
  });

  it("pond almost full: tops the pond off, splits the rest 5/8 – 3/8", () => {
    expect(splitRemainder(16825, { pondRoomCents: 5780, hasDebt: true })).toEqual({
      funCents: 3365,
      pondCents: 5780,
      extraDebtCents: 4800,
      savingsCents: 2880,
    });
  });

  it("no debts → 80 / 20 savings / fun", () => {
    expect(splitRemainder(16825, { pondRoomCents: 0, hasDebt: false })).toEqual({
      funCents: 3365,
      pondCents: 0,
      extraDebtCents: 0,
      savingsCents: 13460,
    });
  });
});

describe("Step 4 top-up taken from a paycheck's split", () => {
  it("takes from fun → savings → extra debt → pond", () => {
    const split = { funCents: 3365, pondCents: 0, extraDebtCents: 8412, savingsCents: 5048 };
    expect(takeTopUp(split, 8825)).toEqual({
      split: { funCents: 0, pondCents: 0, extraDebtCents: 8000, savingsCents: 0 },
      takenCents: 8825,
    });
  });

  it("never takes more than the split has", () => {
    const split = { funCents: 10, pondCents: 5, extraDebtCents: 0, savingsCents: 0 };
    expect(takeTopUp(split, 100)).toEqual({
      split: { funCents: 0, pondCents: 0, extraDebtCents: 0, savingsCents: 0 },
      takenCents: 15,
    });
  });
});

describe("routing extra debt and savings", () => {
  const debts = [
    { id: "car", roomCents: 5000, rank: 2 },
    { id: "visa", roomCents: 3000, rank: 1 },
  ];

  it("extra debt goes to rank 1, overflow down the ranks, then savings", () => {
    expect(routeExtraDebt(2000, debts)).toEqual({ payments: [{ debtId: "visa", cents: 2000 }], overflowCents: 0 });
    expect(routeExtraDebt(9000, debts)).toEqual({
      payments: [
        { debtId: "visa", cents: 3000 },
        { debtId: "car", cents: 5000 },
      ],
      overflowCents: 1000,
    });
  });

  it("savings fill goals in rank order; General savings takes the rest", () => {
    const goals = [
      { id: "general", targetCents: null, savedCents: 0, rank: 9 },
      { id: "trip", targetCents: 10000, savedCents: 7000, rank: 1 },
    ];
    expect(routeSavings(5048, goals)).toEqual([
      { goalId: "trip", cents: 3000 },
      { goalId: "general", cents: 2048 },
    ]);
  });

  it("default goal gets everything when there are no other goals", () => {
    expect(routeSavings(5048, [{ id: "general", targetCents: null, savedCents: 0, rank: 1 }])).toEqual([
      { goalId: "general", cents: 5048 },
    ]);
  });
});
