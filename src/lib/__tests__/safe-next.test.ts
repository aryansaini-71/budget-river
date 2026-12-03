import { describe, expect, it } from "vitest";
import { safeNextPath } from "../safe-next";

describe("safeNextPath", () => {
  it("keeps a normal in-app path", () => {
    expect(safeNextPath("/river")).toBe("/river");
    expect(safeNextPath("/debts?tab=1")).toBe("/debts?tab=1");
  });

  it("falls back to /river when missing or empty", () => {
    expect(safeNextPath(null)).toBe("/river");
    expect(safeNextPath("")).toBe("/river");
  });

  it("rejects links to other websites", () => {
    expect(safeNextPath("https://evil.example")).toBe("/river");
    expect(safeNextPath("//evil.example")).toBe("/river");
    expect(safeNextPath("/\\evil.example")).toBe("/river");
    expect(safeNextPath("river")).toBe("/river");
  });
});
