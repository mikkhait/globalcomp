import { describe, expect, it } from "vitest";
import { bandRows } from "../../src/ui/bands";
import { toUsd } from "../../src/ui/fx";

describe("bandRows", () => {
  it("returns L2–L6 in order with p25/p50/p75", () => {
    const rows = bandRows({
      L2: { p25: 10, p50: 20, p75: 30 },
      L3: { p25: 15, p50: 25, p75: 35 },
      L4: { p25: 40, p50: 50, p75: 60 },
      L5: { p25: 70, p50: 80, p75: 90 },
      L6: { p25: 100, p50: 110, p75: 120 },
    });
    expect(rows.map((r) => r.level)).toEqual(["L2", "L3", "L4", "L5", "L6"]);
    expect(rows[2]).toEqual({ level: "L4", p25: 40, p50: 50, p75: 60 });
  });
});

describe("toUsd", () => {
  const fx = { EUR: 1.0907, GBP: 1.3056 };
  it("leaves USD unchanged", () => {
    expect(toUsd(100, "USD", fx)).toBe(100);
  });
  it("multiplies by USD-per-unit", () => {
    expect(toUsd(100, "EUR", fx)).toBeCloseTo(109.07);
  });
});
