/**
 * California 2026, single. Hand-computed from:
 *  FTB 2026 Form 540 Schedule X — https://www.ftb.ca.gov/forms/2026/2026-540-tax-rate-schedules.pdf
 *  Std deduction $5,900 / exemption credit $158 — https://www.ftb.ca.gov/about-ftb/newsroom/tax-news/2026/10.html
 *  MHST 1% over $1M — R&TC §17043
 *  SDI 1.3%, no wage limit; UI 3.4% / ETT 0.1% on $7,000 — https://edd.ca.gov/en/payroll_taxes/rates_and_withholding/
 *  FUTA credit reduction 1.5% (2026) — https://oui.doleta.gov/unemploy/docs/final_credit_states_2026.xlsx
 */
import { describe, expect, it } from "vitest";
import { run } from "./helpers";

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
