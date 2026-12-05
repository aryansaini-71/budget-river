import { describe, expect, it } from "vitest";
import { todayIn } from "../today";

describe("todayIn: the calendar date in the user's timezone", () => {
  it("Edmonton is still on the previous day late in the UTC evening", () => {
    const now = new Date("2027-02-01T05:30:00Z"); // Jan 31, 22:30 in Edmonton (UTC−7)
    expect(todayIn("America/Edmonton", now)).toBe("2027-01-31");
    expect(todayIn("UTC", now)).toBe("2027-02-01");
  });

  it("an unknown timezone falls back to America/Edmonton", () => {
    expect(todayIn("Not/AZone", new Date("2027-02-01T05:30:00Z"))).toBe("2027-01-31");
  });
});
