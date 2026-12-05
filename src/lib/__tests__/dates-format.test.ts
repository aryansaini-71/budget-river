import { describe, expect, it } from "vitest";
import { formatDay, formatMonthYear } from "../dates-format";

describe("date display", () => {
  it("formats a plan day and a debt-free month (docs/04: month + year)", () => {
    expect(formatDay("2027-01-22")).toBe("Fri, Jan 22");
    expect(formatMonthYear("2029-03-14")).toBe("March 2029");
    expect(formatMonthYear({ year: 2027, month: 1 })).toBe("January 2027");
  });
});
