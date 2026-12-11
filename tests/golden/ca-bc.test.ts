/**
 * British Columbia, single, annual (runs after ca-federal). Hand-computed from research/…/bc.md:
 *  Brackets + BPA 13,216 (2026 = 2027, indexation paused) — T4127-JAN 2027 Tables 8.1/8.22, gov.bc.ca tax-rates
 *  BC tax reduction $690 − 3.56% × (net income − 25,570) — gov.bc.ca (Budget 2026)
 *  EHT 1.95% (payroll > $1.5M) — gov.bc.ca employer-health-tax-overview
 *  WorkSafeBC CU 763007 0.15% to $130,800 (2027) — WorkSafeBC 2027 Classification and Rate List
 */
import { describe, expect, it } from "vitest";
import { toMajor, toMinor } from "../../src/engine/money";
import { run, withBonus } from "./helpers";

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

/**
 * Bonus (design spec section 5). Hand-worked by an independent Decimal calculation from the tables cited above and in
 * ca-federal.test.ts (no engine code). Income tax is checked to ±1 (design spec section 9 tolerance); contributions exactly.
 *
 * Plain engineer L4 at P50: base CAD 157,075 + 10 % bonus 15,707.50 = CAD 172,782.50. Every CPP, CPP2 and EI amount is
 * already at its maximum at base, so the bonus adds no contribution; it is taxed at the ordinary marginal rates.
 *  Taxable income 172,782.50 − 711 − 416 = 171,655.50 (base 155,948). Federal: 14 % × 58,523 + 20.5 % × 58,522 +
 *    26 % × 54,610.50 − 14 % × (16,452 + 1,501 + 3,519.45 + 1,123.07) = 31,225.59; at base 27,141.64, so the bonus adds
 *    26 % × 15,707.50 = 4,083.95. BC: 5.6 % × 50,363 + 7.7 % × 50,365 + 10.5 % × 14,920 + 12.29 % × 24,782 + 14.7 % × 31,225.50
 *    − 5.6 % × (13,216 + 3,519.45 + 1,123.07) = 14,900.81; at base 12,591.81, so the bonus adds 14.7 % × 15,707.50 = 2,308.90.
 *    (Base and bonus both sit in the federal 26 % band 117,045–181,440 and the BC 14.7 % band 140,430–190,405; the basic
 *    personal amount only tapers above 181,440, so it is the full 16,452.) EHT 1.95 % × 172,782.50 = 3,369.26 (base 3,062.96).
 *
 * Bonus into the CPP / CPP2 ceilings: base CAD 70,000 + 10 % = 77,000. EI is already at its 68,900 maximum (1,123.07); the
 *  bonus lifts pay past the 74,600 YMPE, so CPP and the first additional CPP reach their maxima (4.95 % × 71,100 = 3,519.45,
 *  1 % × 71,100 = 711; at base 3,291.75 and 665) and CPP2 starts: 4 % × (77,000 − 74,600) = 96.
 *  Taxable 77,000 − 711 − 96 = 76,193. Federal 14 % × 58,523 + 20.5 % × 17,670 − 14 % × (16,452 + 1,501 + 3,519.45 + 1,123.07)
 *  = 8,652.20; BC 5.6 % × 50,363 + 7.7 % × 25,830 − 5.6 % × (13,216 + 3,519.45 + 1,123.07) = 3,809.16.
 *  At base: taxable 69,335, federal 7,278.19, BC 3,293.85.
 */
describe("ca-bc 2026 — 10 % bonus on an L4 P50 base of CAD 157,075", () => {
  const D = "2026-06-01";
  const near = (actual: number, expected: number) => expect(Math.abs(actual - expected)).toBeLessThanOrEqual(1);

  it("the bonus is added to annual gross and the take-home is gross minus the hand-worked chain", () => {
    const b = withBonus("ca-bc", 157075, 10, D);
    expect(b.gross).toBe(toMinor(172782.5));
    near(toMajor(b.employee.net), 172782.5 - 31225.5872 - 14900.8122 - 3519.45 - 711 - 416 - 1123.07);
  });

  it("every contribution is at its maximum, so the bonus adds none; income tax takes it at 26 % federal + 14.7 % BC", () => {
    const r = run(BC, 172782.5, D);
    const r0 = run(BC, 157075, D);
    expect(r.amt("cpp-base")).toBe(3519.45);
    expect(r.amt("cpp-first-additional")).toBe(711);
    expect(r.amt("cpp2")).toBe(416);
    expect(r.amt("ei")).toBe(1123.07);
    for (const id of ["cpp-base", "cpp-first-additional", "cpp2", "ei", "cpp-employer", "cpp2-employer", "ei-employer"]) {
      expect(r.amt(id)).toBe(r0.amt(id));
    }
    expect(r.taxable).toBe(171655.5);
    near(r.amt("ca-federal-tax"), 31225.5872);
    near(r.amt("ca-federal-tax") - r0.amt("ca-federal-tax"), 0.26 * 15707.5);
    near(r.amt("bc-income-tax"), 14900.8122);
    near(r.amt("bc-income-tax") - r0.amt("bc-income-tax"), 0.147 * 15707.5);
  });

  it("EHT (1.95 % of payroll, no cap) is the one employer line that grows with the bonus", () => {
    expect(run(BC, 172782.5, D).amt("bc-eht")).toBe(3369.26);
    expect(run(BC, 157075, D).amt("bc-eht")).toBe(3062.96);
  });

  it("CAD 70,000 + 10 %: the bonus carries pay past the YMPE, so CPP reaches its maximum and CPP2 starts", () => {
    const b = withBonus("ca-bc", 70000, 10, D);
    expect(b.gross).toBe(toMinor(77000));
    near(toMajor(b.employee.net), 77000 - 8652.1972 - 3809.16088 - 3519.45 - 711 - 96 - 1123.07);
    const r = run(BC, 77000, D);
    const r0 = run(BC, 70000, D);
    expect(r0.has("cpp2")).toBe(false);
    expect(r0.amt("cpp-base")).toBe(3291.75);
    expect(r0.amt("cpp-first-additional")).toBe(665);
    expect(r.amt("cpp-base")).toBe(3519.45);
    expect(r.amt("cpp-first-additional")).toBe(711);
    expect(r.amt("cpp2")).toBe(96);
    expect(r.amt("cpp2-employer")).toBe(96);
    expect(r.amt("cpp-employer")).toBe(4230.45);
    expect(r.amt("ei")).toBe(1123.07);
    expect(r0.amt("ei")).toBe(1123.07);
    expect(r.taxable).toBe(76193);
    near(r.amt("ca-federal-tax"), 8652.1972);
    near(r.amt("bc-income-tax"), 3809.16088);
    near(r0.amt("ca-federal-tax"), 7278.1852);
    near(r0.amt("bc-income-tax"), 3293.84608);
  });
});
