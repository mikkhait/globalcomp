/**
 * Canada federal (outside Quebec), single, annual. Hand-computed from:
 *  Brackets 2026 — https://www.canada.ca/en/revenue-agency/services/tax/individuals/tax-rates-brackets/current-year.html
 *  BPA / CEA 2026–2027 — canada.ca "adjustment-personal-income-tax-benefit-amounts"
 *  2027 brackets, BPA formula — T4127-JAN 2027 (124th ed.) Tables 8.1–8.7
 *  CPP/CPP2/EI — canada.ca CPP and EI rate tables (2026: 5.95% / YMPE 74,600 / YAMPE 85,000 / EI 1.63% MIE 68,900;
 *  2027: 5.75% / 76,700 / 87,400 / EI 1.64% MIE 70,800)
 */
import { describe, expect, it } from "vitest";
import { run } from "./helpers";

const FED = ["ca-federal"];

describe("ca-federal 2026", () => {
  it("$100,000: CPP, CPP2, EI at their maximums; taxable; federal tax", () => {
    const r = run(FED, 100000, "2026-06-01");
    expect(r.amt("cpp-base")).toBe(3519.45); // 4.95% × (74,600 − 3,500)
    expect(r.amt("cpp-first-additional")).toBe(711); // 1% × 71,100
    expect(r.amt("cpp2")).toBe(416); // 4% × (85,000 − 74,600)
    expect(r.amt("ei")).toBe(1123.07); // 1.63% × 68,900
    expect(r.taxable).toBe(98873); // 100,000 − 711 − 416
    // 14% × 58,523 + 20.5% × (98,873 − 58,523) − 14% × (16,452 + 1,501 + 3,519.45 + 1,123.07)
    const fed = 0.14 * 58523 + 0.205 * (98873 - 58523) - 0.14 * (16452 + 1501 + 3519.45 + 1123.07);
    expect(Math.abs(r.amt("ca-federal-tax") - fed)).toBeLessThanOrEqual(1); // 13,301.60
    expect(r.amt("cpp-employer")).toBe(4230.45);
    expect(r.amt("cpp2-employer")).toBe(416);
    expect(r.amt("ei-employer")).toBe(1572.3);
  });

  it("$50,000: under every cap", () => {
    const r = run(FED, 50000, "2026-06-01");
    expect(r.amt("cpp-base")).toBeCloseTo(0.0495 * 46500, 2); // 2,301.75
    expect(r.amt("cpp-first-additional")).toBe(465);
    expect(r.has("cpp2")).toBe(false);
    expect(r.amt("ei")).toBe(815);
  });

  it("caps at YMPE / YAMPE / MIE, and $1 above", () => {
    expect(run(FED, 74600, "2026-06-01").has("cpp2")).toBe(false);
    expect(run(FED, 74601, "2026-06-01").amt("cpp-first-additional")).toBe(711);
    expect(run(FED, 85001, "2026-06-01").amt("cpp2")).toBe(416);
    expect(run(FED, 68901, "2026-06-01").amt("ei")).toBe(1123.07);
  });

  it("BPA tapers from 16,452 to 14,829 between 181,440 and 258,482", () => {
    const r = run(FED, 220000, "2026-06-01");
    const taxable = 220000 - 711 - 416; // 218,873
    const bpa = 16452 - ((taxable - 181440) * 1623) / (258482 - 181440);
    const tax =
      0.14 * 58523 + 0.205 * (117045 - 58523) + 0.26 * (181440 - 117045) + 0.29 * (taxable - 181440) -
      0.14 * (bpa + 1501 + 3519.45 + 1123.07);
    expect(Math.abs(r.amt("ca-federal-tax") - tax)).toBeLessThanOrEqual(1);
  });
});

describe("ca-federal 2027", () => {
  it("$100,000: CPP 5.75% (base 4.75%), EI 1.64%", () => {
    const r = run(FED, 100000, "2027-01-01");
    expect(r.amt("cpp-base") + r.amt("cpp-first-additional")).toBeCloseTo(4209, 2);
    expect(r.amt("cpp-first-additional")).toBe(732);
    expect(r.amt("cpp2")).toBe(428);
    expect(r.amt("ei")).toBe(1161.12);
    expect(r.amt("ei-employer")).toBe(1625.57);
  });

  it("switches on 2027-01-01 without code changes", () => {
    expect(run(FED, 100000, "2026-12-31").amt("ei")).toBe(1123.07);
    expect(run(FED, 100000, "2027-01-01").amt("ei")).toBe(1161.12);
  });
});
