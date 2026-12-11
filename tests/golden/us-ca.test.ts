/**
 * California 2026, single. Hand-computed from:
 *  FTB 2026 Form 540 Schedule X — https://www.ftb.ca.gov/forms/2026/2026-540-tax-rate-schedules.pdf
 *  Std deduction $5,900 / exemption credit $158 — https://www.ftb.ca.gov/about-ftb/newsroom/tax-news/2026/10.html
 *  MHST 1% over $1M — R&TC §17043
 *  SDI 1.3%, no wage limit; UI 3.4% / ETT 0.1% on $7,000 — https://edd.ca.gov/en/payroll_taxes/rates_and_withholding/
 *  FUTA credit reduction 1.5% (2026) — https://oui.doleta.gov/unemploy/docs/final_credit_states_2026.xlsx
 */
import { describe, expect, it } from "vitest";
import { toMinor } from "../../src/engine/money";
import { netMinor, run, withBonus } from "./helpers";

const CA = ["us-federal", "us-ca"];

describe("us-ca 2026", () => {
  it("$150,000: PIT, SDI and employer payroll taxes", () => {
    const r = run(CA, 150000, "2026-06-01");
    // taxable 144,100 → 3,310.88 + 9.3% × (144,100 − 75,197) − 158 credit
    expect(r.amt("ca-income-tax")).toBeCloseTo(3310.88 + 0.093 * (144100 - 75197) - 158, 2); // 9,560.86
    expect(r.has("ca-mhst")).toBe(false);
    expect(r.amt("ca-sdi")).toBe(1950);
    expect(r.amt("ca-ui")).toBe(238);
    expect(r.amt("ca-ett")).toBe(7);
    expect(r.amt("ca-futa-credit-reduction")).toBe(105);
  });

  it("SDI has no wage cap", () => {
    expect(run(CA, 400000, "2026-06-01").amt("ca-sdi")).toBe(5200);
  });

  it("$1,200,000: Mental Health Services Tax on taxable income over $1M", () => {
    expect(run(CA, 1200000, "2026-06-01").amt("ca-mhst")).toBeCloseTo(0.01 * (1194100 - 1000000), 2); // 1,941
  });

  it("the exemption credit never makes tax negative", () => {
    expect(run(CA, 6000, "2026-06-01").amt("ca-income-tax")).toBe(0);
  });

  it("2027 has no published CA rules: federal 2027 + CA 2026, flagged stale", () => {
    const r = run(CA, 150000, "2027-02-01");
    expect(r.rulesUsed.map((u) => [u.component, u.effectiveFrom])).toEqual([
      ["us-federal", "2027-01-01"],
      ["us-ca", "2026-01-01"],
    ]);
    expect(r.stale.map((x) => x.component)).toEqual(["us-ca"]);
  });
});

/**
 * Bonus (design spec section 5): a plain engineer L4 at P50 earns $180,250 base; a 10 % bonus ($18,025) is part of
 * annual gross, $198,275, and goes through the same chain as base pay. Expected values are hand-worked by an
 * independent Decimal calculation from the same published tables as above (no engine code), each line rounded to the
 * cent; the second column of every comparison is the same arithmetic at $180,250 without the bonus.
 *  Federal 2026: taxable 198,275 − 16,100 = 182,175, inside the 24 % band (105,700–201,775): 17,966 + 24 % × 76,475 = 36,320;
 *    at $180,250 taxable 164,150 → 31,994. The bonus adds 24 % × 18,025 = 4,326: the ordinary marginal rate, not the 22 %
 *    optional flat supplemental-withholding rate (IRS Pub 15, Topic 560 — a withholding method, out of scope here).
 *  California 2026: taxable 198,275 − 5,900 = 192,375, inside the 9.3 % band (75,197–384,109):
 *    114.56 + 314.02 + 628.16 + 998.22 + 1,255.92 + 9.3 % × 117,178 − 158 = 14,050.43; at $180,250 → 12,374.11.
 *    The bonus adds 9.3 % × 18,025 = 1,676.33, not the 10.23 % supplemental withholding rate.
 *  Social Security: 6.2 % × min(198,275; 184,500) = 11,439. $180,250 sat $4,250 under the wage base, so the bonus adds only
 *    11,439 − 11,175.50 = 263.50 (6.2 % × 4,250), not 6.2 % × 18,025 = 1,117.55. Medicare 1.45 % has no cap: 2,874.99;
 *    Additional Medicare starts above $200,000 and 198,275 is below it. CA SDI 1.3 % has no cap: 2,577.58.
 */
describe("us-ca 2026 — 10 % bonus on an L4 P50 base of $180,250", () => {
  const D = "2026-06-01";
  const BASE = 180250;
  const GROSS = 198275;

  it("the bonus is added to annual gross and the take-home is gross minus the hand-worked chain", () => {
    const b = withBonus("us-ca", BASE, 10, D);
    expect(b.gross).toBe(toMinor(GROSS));
    expect(b.employee.net).toBe(netMinor(GROSS, [36320, 14050.43, 11439, 2874.99, 2577.58]));
  });

  it("federal and California income tax take the bonus at the ordinary marginal rates", () => {
    const r = run(CA, GROSS, D);
    const r0 = run(CA, BASE, D);
    expect(r.taxable).toBe(182175);
    expect(r.amt("us-income-tax")).toBe(36320);
    expect(r.amt("us-income-tax") - r0.amt("us-income-tax")).toBeCloseTo(0.24 * 18025, 2); // 4,326
    expect(r.amt("ca-income-tax")).toBe(14050.43);
    expect(r.amt("ca-income-tax") - r0.amt("ca-income-tax")).toBeCloseTo(0.093 * 18025, 1); // 1,676.33
    expect(r.has("ca-mhst")).toBe(false);
  });

  it("the bonus pushes Social Security into its wage base: only the last $4,250 below the cap is taxed", () => {
    const r = run(CA, GROSS, D);
    const r0 = run(CA, BASE, D);
    expect(r0.amt("us-social-security")).toBe(11175.5);
    expect(r.amt("us-social-security")).toBe(11439);
    expect(r.amt("us-social-security") - r0.amt("us-social-security")).toBe(263.5);
    expect(r.amt("us-social-security-employer")).toBe(11439);
    expect(r.amt("us-medicare")).toBe(2874.99);
    expect(r.has("us-additional-medicare")).toBe(false);
    expect(r.amt("ca-sdi")).toBe(2577.58);
  });

  it("employer payroll taxes on a capped wage base do not move with the bonus", () => {
    const r = run(CA, GROSS, D);
    expect(r.amt("us-futa")).toBe(42);
    expect(r.amt("ca-ui")).toBe(238);
    expect(r.amt("ca-ett")).toBe(7);
    expect(r.amt("ca-futa-credit-reduction")).toBe(105);
    expect(r.amt("us-medicare-employer")).toBe(2874.99);
  });
});
