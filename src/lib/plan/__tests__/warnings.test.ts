import { describe, expect, it } from "vitest";
import { describeMonthWarning, describePaycheckWarning } from "../warnings";

describe("warnings in plain words", () => {
  it("month warnings", () => {
    expect(describeMonthWarning({ kind: "poolShort", shortCents: 12345 })).toBe("Your bills pool is $123.45 short for this month's early bills.");
    expect(describeMonthWarning({ kind: "poolBuilding", toGoCents: 22000 })).toBe("Building your bills pool: $220.00 to go");
  });

  it("paycheck warnings", () => {
    expect(describePaycheckWarning({ kind: "catchingUp", billName: "Rent", cents: 5000 })).toBe("Catching up $50.00 for Rent");
    expect(describePaycheckWarning({ kind: "essentialsShort", shortCents: 2000 })).toBe("Essentials short $20.00 this week");
    expect(describePaycheckWarning({ kind: "funPaused", billName: "Rent", billDate: "2027-02-01", topUpCents: 3000 })).toBe(
      "Fun paused: $30.00 goes to the bills pool for Rent on Mon, Feb 1",
    );
    expect(describePaycheckWarning({ kind: "paycheckShortfall", shortCents: 1000, carriedTo: null })).toBe(
      "This paycheck is $10.00 short of its bills share",
    );
    expect(describePaycheckWarning({ kind: "smallRemainder" })).toBe("Not much left after bills this time");
    expect(describePaycheckWarning({ kind: "overrideCapped", channel: "savings", wantedCents: 9000, appliedCents: 5000 })).toBe(
      "Your savings change was capped at $50.00 (you asked for $90.00)",
    );
  });
});
