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

/**
 * Bonus (design spec section 5), Ukraine, employee. Hand-worked from the statute arithmetic above by an independent Decimal
 * calculation (no engine code). A bonus is ordinary salary income: PIT 18 % and the 5 % military levy apply to the whole of it, and
 * it counts in the monthly ESV base up to the 20 × 8,647 = 172,940 cap. Ukraine's band is quoted in USD, so these cases pin the
 * tax chain on a UAH gross (the 10 % is added to base pay before conversion by compute(), already covered by the engine tests).
 * The model spreads pay evenly, so the monthly ESV cap applies to one twelfth of the year; a bonus paid in a single month is not modelled.
 *
 * Plain engineer L4: base UAH 1,440,000 (about USD 32,000 at the December snapshot, the P50 band) + 10 % bonus 144,000 = UAH 1,584,000
 *  (132,000 a month). PIT 18 % = 285,120 (base 259,200: +18 % × 144,000 = 25,920), military levy 5 % = 79,200 (base 72,000: +7,200),
 *  employer ESV 22 % × 132,000 × 12 = 348,480 (base 22 % × 120,000 × 12 = 316,800); the employee pays no ESV.
 *
 * Bonus across the ESV cap: base UAH 1,920,000 (160,000 a month) + 10 % = UAH 2,112,000 (176,000 a month, over 172,940). PIT 380,160
 *  (base 345,600), levy 105,600 (base 96,000), employer ESV 22 % × 172,940 × 12 = 456,561.60 (base 22 % × 160,000 × 12 = 422,400):
 *  the bonus adds 34,161.60 to ESV, not 22 % × 192,000 = 42,240.
 */
describe("ua 2026 — 10 % bonus on an L4 base of UAH 1,440,000", () => {
  const D = "2026-06-01";

  it("PIT and the military levy take the bonus at the ordinary flat rates; ESV is the employer's 22 %", () => {
    const r = run(UA, 1584000, D);
    const r0 = run(UA, 1440000, D);
    expect(r0.amt("ua-income-tax")).toBe(259200);
    expect(r.amt("ua-income-tax")).toBe(285120);
    expect(r.amt("ua-income-tax") - r0.amt("ua-income-tax")).toBe(0.18 * 144000); // 25,920
    expect(r0.amt("ua-military-levy")).toBe(72000);
    expect(r.amt("ua-military-levy")).toBe(79200);
    expect(r.lines.social).toEqual([]);
    expect(r0.amt("ua-esv-employer")).toBe(316800);
    expect(r.amt("ua-esv-employer")).toBe(348480);
    expect(1584000 - r.employeeTotal).toBe(1584000 - 285120 - 79200);
  });
});

describe("ua 2026 — 10 % bonus that crosses the monthly ESV cap", () => {
  const D = "2026-06-01";

  it("UAH 1,920,000 + 10 % = 2,112,000: ESV stops at 20 × the minimum wage; PIT and the levy do not", () => {
    const r = run(UA, 2112000, D);
    const r0 = run(UA, 1920000, D);
    expect(r0.amt("ua-esv-employer")).toBe(422400);
    expect(r.amt("ua-esv-employer")).toBe(456561.6);
    expect(r.amt("ua-esv-employer") - r0.amt("ua-esv-employer")).toBeCloseTo(34161.6, 2);
    expect(r0.amt("ua-income-tax")).toBe(345600);
    expect(r.amt("ua-income-tax")).toBe(380160);
    expect(r0.amt("ua-military-levy")).toBe(96000);
    expect(r.amt("ua-military-levy")).toBe(105600);
  });
});
