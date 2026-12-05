import { describe, expect, it } from "vitest";
import {
  ceilDiv,
  floorDiv,
  formatCAD,
  mulDivCeil,
  mulDivFloor,
  splitEvenly,
  toCents,
} from "../money";

describe("toCents", () => {
  it("parses dollars and cents without floating point", () => {
    expect(toCents("12.34")).toBe(1234);
    expect(toCents("0.10")).toBe(10);
    expect(toCents("0.1")).toBe(10);
    expect(toCents("700")).toBe(70000);
    expect(toCents("1,100.00")).toBe(110000);
    expect(toCents(" $5.5 ")).toBe(550);
  });

  it("parses negative amounts", () => {
    expect(toCents("-3.07")).toBe(-307);
  });

  it("rejects bad input", () => {
    expect(() => toCents("")).toThrow();
    expect(() => toCents("abc")).toThrow();
    expect(() => toCents("1.234")).toThrow(); // fractions of a cent
    expect(() => toCents("1.2.3")).toThrow();
  });
});

describe("formatCAD", () => {
  it("formats cents as Canadian dollars", () => {
    expect(formatCAD(1234)).toBe("$12.34");
    expect(formatCAD(70000)).toBe("$700.00");
    expect(formatCAD(110000)).toBe("$1,100.00");
    expect(formatCAD(5)).toBe("$0.05");
    expect(formatCAD(-307)).toBe("-$3.07");
  });
});

describe("integer division", () => {
  it("floorDiv and ceilDiv round the right way", () => {
    expect(floorDiv(7, 2)).toBe(3);
    expect(ceilDiv(7, 2)).toBe(4);
    expect(ceilDiv(212700, 4)).toBe(53175);
    expect(floorDiv(-7, 2)).toBe(-4);
    expect(ceilDiv(-7, 2)).toBe(-3);
    expect(ceilDiv(8, 2)).toBe(4);
  });

  it("mulDiv rounds a × m / d without losing cents", () => {
    // docs/03: $10.00 weekly bill → ceil(1000 × 52 / 12) = 4334
    expect(mulDivCeil(1000, 52, 12)).toBe(4334);
    expect(mulDivFloor(1000, 52, 12)).toBe(4333);
    // 5/8 of 13460 = 8412.5 → floor 8412 (worked example)
    expect(mulDivFloor(13460, 5, 8)).toBe(8412);
    // 20% of 16825 = 3365
    expect(mulDivFloor(16825, 20, 100)).toBe(3365);
  });

  it("mulDiv stays exact for very large products", () => {
    // 99,999,999.99 × 9,999,999,999 / 3 would overflow normal numbers.
    expect(mulDivFloor(9_999_999_999, 9_999_999_999, 9_999_999_999)).toBe(9_999_999_999);
  });

  it("rejects non-integers", () => {
    expect(() => ceilDiv(1.5, 2)).toThrow();
    expect(() => mulDivCeil(1, 2, 0)).toThrow();
  });
});

describe("splitEvenly", () => {
  it("splits into parts that add up exactly", () => {
    expect(splitEvenly(40000, 4)).toEqual([10000, 10000, 10000, 10000]);
    expect(splitEvenly(1000, 3)).toEqual([334, 334, 332]);
    expect(splitEvenly(0, 2)).toEqual([0, 0]);
  });

  it("returns an empty list for zero parts", () => {
    expect(splitEvenly(500, 0)).toEqual([]);
  });
});

describe("toDollarInput (form defaults)", () => {
  it("cents → a plain amount a form field can hold", async () => {
    const { toDollarInput } = await import("../money");
    expect(toDollarInput(123456)).toBe("1234.56");
    expect(toDollarInput(70000)).toBe("700");
    expect(toDollarInput(5)).toBe("0.05");
    expect(toDollarInput(null)).toBe("");
  });
});
