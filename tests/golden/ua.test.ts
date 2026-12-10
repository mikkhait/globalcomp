/**
 * Ukraine 2026, employee on an indefinite full-time contract, resident, single, no dependants, general regime (not
 * Diia.City), pay spread evenly over the year. No official payroll calculator exists, so the numbers are the statute as
 * arithmetic, read from zakon.rada.gov.ua:
 *   PIT 18 % of the whole pay: Tax Code art. 167.1. Military levy 5 % of the same income: State Tax Service notice
 *     https://svp.tax.gov.ua/media-ark/news-ark/1006912.html (the Tax Code's Section XX was not read directly: see the YAML notes).
 *   Employee ESV: none (Law 2464-VI art. 8(2), the contribution is the employer's). Employer ESV 22 % of the monthly pay, at least
 *     the minimum wage 8,647 (Budget Law 4695-IX art. 8; Law 2464 art. 8(5)) and at most 20 x the minimum wage = 172,940 (art. 32).
 *   The social tax benefit (PSP) is left out: it applies only to months with pay under 4,660, far below any band here.
 */
import { describe, expect, it } from "vitest";
import { ScenarioError } from "../../src/engine/types";
import { run } from "./helpers";

const UA = ["ua"];
const D = "2026-06-01";

describe("ua 2026", () => {
  it("UAH 1,200,000 (100,000 a month): PIT 18 %, levy 5 %, ESV 22 %", () => {
    const r = run(UA, 1200000, D);
    expect(r.amt("ua-income-tax")).toBe(216000);
    expect(r.amt("ua-military-levy")).toBe(60000);
    expect(r.lines.social).toEqual([]); // the employee pays no ESV
    expect(r.amt("ua-esv-employer")).toBe(264000);
    expect(r.employeeTotal).toBe(276000);
  });
  it("ESV floor: pay at or under 12 x 8,647 = 103,764 pays the minimum 1,902.34 a month", () => {
    expect(run(UA, 60000, D).amt("ua-esv-employer")).toBe(22828.08);
    expect(run(UA, 103764, D).amt("ua-esv-employer")).toBe(22828.08);
    expect(run(UA, 103765, D).amt("ua-esv-employer")).toBe(22828.32); // 8,647.08 a month → 22 % = 1,902.36 (rounded monthly) × 12
  });
  it("ESV cap: 20 x 8,647 = 172,940 a month, 456,561.60 a year", () => {
    expect(run(UA, 2075280, D).amt("ua-esv-employer")).toBe(456561.6);
    expect(run(UA, 2400000, D).amt("ua-esv-employer")).toBe(456561.6);
    expect(run(UA, 2400000, D).amt("ua-income-tax")).toBe(432000);
  });
  it("2027 reuses the 2026 rules and says so (the 2027 budget law is not passed)", () => {
    expect(run(UA, 1200000, "2027-03-01").stale.map((s) => s.component)).toEqual(["ua"]);
  });
  it("no rules before 2026", () => {
    expect(() => run(UA, 1200000, "2025-12-31")).toThrow(ScenarioError);
  });
});
