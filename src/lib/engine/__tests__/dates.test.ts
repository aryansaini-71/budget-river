import { describe, expect, it } from "vitest";
import {
  addDays,
  clampDay,
  daysInMonth,
  monthEnd,
  monthStart,
  nextMonth,
  parseDate,
} from "../dates";

describe("dates (ISO strings, no clock)", () => {
  it("knows month lengths, including leap years", () => {
    expect(daysInMonth(2027, 1)).toBe(31);
    expect(daysInMonth(2027, 2)).toBe(28);
    expect(daysInMonth(2028, 2)).toBe(29);
    expect(daysInMonth(2027, 4)).toBe(30);
  });

  it("adds days across month and year ends", () => {
    expect(addDays("2027-01-29", 7)).toBe("2027-02-05");
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2027-01-01", -1)).toBe("2026-12-31");
  });

  it("gives month start/end and the next month", () => {
    expect(monthStart(2027, 1)).toBe("2027-01-01");
    expect(monthEnd(2027, 2)).toBe("2027-02-28");
    expect(nextMonth({ year: 2027, month: 12 })).toEqual({ year: 2028, month: 1 });
  });

  it("clamps a due day to the month's last day", () => {
    expect(clampDay(2027, 2, 31)).toBe("2027-02-28");
    expect(clampDay(2027, 1, 5)).toBe("2027-01-05");
  });

  it("rejects malformed dates", () => {
    expect(() => parseDate("2027-1-5")).toThrow();
    expect(() => parseDate("2027-02-30")).toThrow();
  });
});
