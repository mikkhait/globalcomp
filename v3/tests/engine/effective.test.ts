import { describe, expect, it } from "vitest";
import { isIsoDate, NoRulesInForceError, selectInForce, todayLocal } from "../../src/engine/effective";

const rules = [
  { effectiveFrom: "2026-01-01", tag: "2026" },
  { effectiveFrom: "2027-01-01", tag: "2027" },
];

describe("selectInForce", () => {
  it("picks the 2026 rules on the last day of 2026", () => {
    expect(selectInForce(rules, "2026-12-31").tag).toBe("2026");
  });

  it("switches to the 2027 rules on 2027-01-01", () => {
    expect(selectInForce(rules, "2027-01-01").tag).toBe("2027");
  });

  it("keeps the newest rules in force indefinitely", () => {
    expect(selectInForce(rules, "2031-06-01").tag).toBe("2027");
  });

  it("does not depend on input order", () => {
    expect(selectInForce([...rules].reverse(), "2026-06-01").tag).toBe("2026");
  });

  it("throws NoRulesInForceError before the first rule", () => {
    expect(() => selectInForce(rules, "2025-12-31")).toThrow(NoRulesInForceError);
  });

  it("treats effectiveTo as exclusive", () => {
    const bounded = [{ effectiveFrom: "2026-01-01", effectiveTo: "2026-07-01", tag: "h1" }];
    expect(selectInForce(bounded, "2026-06-30").tag).toBe("h1");
    expect(() => selectInForce(bounded, "2026-07-01")).toThrow(NoRulesInForceError);
  });
});

describe("todayLocal", () => {
  it("uses the local calendar date, not UTC", () => {
    expect(todayLocal(new Date(2026, 11, 31, 23, 30))).toBe("2026-12-31");
    expect(todayLocal(new Date(2027, 0, 1, 0, 5))).toBe("2027-01-01");
  });
});

describe("isIsoDate", () => {
  it("accepts real YYYY-MM-DD dates", () => {
    expect(isIsoDate("2026-12-05")).toBe(true);
    expect(isIsoDate("2028-02-29")).toBe(true);
  });

  it("rejects impossible dates and other formats", () => {
    expect(isIsoDate("2026-02-30")).toBe(false);
    expect(isIsoDate("2027-02-29")).toBe(false);
    expect(isIsoDate("2026-13-01")).toBe(false);
    expect(isIsoDate("02.12.2026")).toBe(false);
    expect(isIsoDate("2026-12-5")).toBe(false);
  });
});
