/**
 * British Columbia, single, annual (runs after ca-federal). Hand-computed from research/…/bc.md:
 *  Brackets + BPA 13,216 (2026 = 2027, indexation paused) — T4127-JAN 2027 Tables 8.1/8.22, gov.bc.ca tax-rates
 *  BC tax reduction $690 − 3.56% × (net income − 25,570) — gov.bc.ca (Budget 2026)
 *  EHT 1.95% (payroll > $1.5M) — gov.bc.ca employer-health-tax-overview
 *  WorkSafeBC CU 763007 0.15% to $130,800 (2027) — WorkSafeBC 2027 Classification and Rate List
 */
import { describe, expect, it } from "vitest";
import { run } from "./helpers";

const BC = ["ca-federal", "ca-bc"];

describe("ca-bc 2026", () => {
  it("$100,000: BC tax on federal taxable income with base-CPP and EI credits", () => {
    const r = run(BC, 100000, "2026-06-01");
    const basic = 0.056 * 50363 + 0.077 * (98873 - 50363); // 6,555.60
    const credits = 0.056 * (13216 + 3519.45 + 1123.07); // 1,000.08
    expect(Math.abs(r.amt("bc-income-tax") - (basic - credits))).toBeLessThanOrEqual(1); // 5,555.52 (no reduction at this income)
  });

  it("$40,000: BC tax reduction applies (netted into BC tax)", () => {
    const r = run(BC, 40000, "2026-06-01");
    const taxable = 40000 - 365; // first-additional CPP 1% × 36,500
    const basic = 0.056 * taxable;
    const credits = 0.056 * (13216 + 0.0495 * 36500 + 0.0163 * 40000);
    const reduction = 690 - 0.0356 * (taxable - 25570); // 189.29
    expect(Math.abs(r.amt("bc-income-tax") - (basic - credits - reduction))).toBeLessThanOrEqual(1); // 1,152.48
  });

  it("the reduction never makes BC tax negative", () => {
    const r = run(BC, 20000, "2026-06-01");
    expect(r.amt("bc-income-tax")).toBe(0);
  });

  it("EHT 1.95% for established employers, none for small", () => {
    expect(run(BC, 100000, "2026-06-01").amt("bc-eht")).toBe(1950);
    expect(run(BC, 100000, "2026-06-01", "small").has("bc-eht")).toBe(false);
  });

  it("2026 WorkSafeBC is not modelled (2026 cap unsourced)", () => {
    const r = run(BC, 100000, "2026-06-01");
    expect(r.has("bc-worksafebc")).toBe(false);
    expect(r.lines.notModelled.map((n) => n.id)).toContain("bc-worksafebc");
  });
});

describe("ca-bc 2027", () => {
  it("WorkSafeBC 0.15% up to $130,800, and $1 above", () => {
    expect(run(BC, 150000, "2027-03-01").amt("bc-worksafebc")).toBeCloseTo(196.2, 2);
    expect(run(BC, 130801, "2027-03-01").amt("bc-worksafebc")).toBeCloseTo(196.2, 2);
    expect(run(BC, 100000, "2027-03-01").amt("bc-worksafebc")).toBe(150);
  });
  it("same brackets as 2026 (indexation paused), on 2027 federal taxable", () => {
    const r = run(BC, 100000, "2027-03-01");
    const taxable = 100000 - 732 - 428;
    const basic = 0.056 * 50363 + 0.077 * (taxable - 50363);
    const credits = 0.056 * (13216 + 0.0475 * 73200 + 1161.12);
    expect(Math.abs(r.amt("bc-income-tax") - (basic - credits))).toBeLessThanOrEqual(1);
    expect(r.stale).toEqual([]);
  });
});

/**
 * CRA PDOC cross-check (research/…/calculator-checks.md). At $60,000 no CPP2 applies and every CPP/EI
 * amount is under its cap, so PDOC's monthly withholding × 12 equals annual liability.
 */
describe("PDOC cross-check, BC, $60,000", () => {
  it("2027 (Jan 2027 PDOC): federal 435.73/mo, BC 214.42/mo", () => {
    const r = run(BC, 60000, "2027-01-01");
    expect(Math.abs(r.amt("ca-federal-tax") - 435.73 * 12)).toBeLessThanOrEqual(1); // 5,228.76
    expect(Math.abs(r.amt("bc-income-tax") - 214.42 * 12)).toBeLessThanOrEqual(1); // 2,573.04
    expect(r.amt("cpp-base") + r.amt("cpp-first-additional")).toBeCloseTo(270.73 * 12, 1);
    expect(r.amt("ei")).toBeCloseTo(82 * 12, 2);
  });
  it("2026 (Jul 2026 PDOC): federal 444.86/mo", () => {
    expect(Math.abs(run(BC, 60000, "2026-06-01").amt("ca-federal-tax") - 444.86 * 12)).toBeLessThanOrEqual(1); // 5,338.32
  });
});
