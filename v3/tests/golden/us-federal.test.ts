/**
 * US federal, single filer. Expected values are hand-computed from the published tables:
 *  2026: IRS Rev. Proc. 2025-32 Table 3 + std deduction $16,100 — https://www.irs.gov/pub/irs-drop/rp-25-32.pdf
 *  2027: IRS Rev. Proc. 2026-35 Table 3 + std deduction $16,600 — https://www.irs.gov/pub/irs-drop/rp-26-35.pdf
 *  SS wage base 2026 $184,500 / 2027 $192,300 — https://www.ssa.gov/oact/cola/cbb.html
 *  Medicare 1.45%, Additional Medicare 0.9% over $200,000 (employee only) — IRS Pub 15, Topic 560
 *  FUTA 6.0% − 5.4% credit on first $7,000 — https://www.irs.gov/businesses/small-businesses-self-employed/futa-credit-reduction
 */
import { describe, expect, it } from "vitest";
import { run } from "./helpers";

const FED = ["us-federal"];

describe("us-federal 2026", () => {
  it("$150,000: income tax, FICA and FUTA", () => {
    const r = run(FED, 150000, "2026-06-01");
    // taxable 133,900 → $17,966 + 24% × (133,900 − 105,700)
    expect(r.amt("us-income-tax")).toBeCloseTo(17966 + 0.24 * (133900 - 105700), 2); // 24,734
    expect(r.amt("us-social-security")).toBe(9300);
    expect(r.amt("us-medicare")).toBe(2175);
    expect(r.has("us-additional-medicare")).toBe(false);
    expect(r.amt("us-social-security-employer")).toBe(9300);
    expect(r.amt("us-medicare-employer")).toBe(2175);
    expect(r.amt("us-futa")).toBe(42);
    expect(r.taxable).toBe(133900);
  });

  it("caps Social Security at the wage base", () => {
    expect(run(FED, 184500, "2026-06-01").amt("us-social-security")).toBe(11439);
    expect(run(FED, 184501, "2026-06-01").amt("us-social-security")).toBe(11439);
    expect(run(FED, 184501, "2026-06-01").amt("us-social-security-employer")).toBe(11439);
  });

  it("$300,000: top brackets and Additional Medicare (employee only)", () => {
    const r = run(FED, 300000, "2026-06-01");
    expect(r.amt("us-income-tax")).toBeCloseTo(58448 + 0.35 * (283900 - 256225), 2); // 68,134.25
    expect(r.amt("us-medicare")).toBe(4350);
    expect(r.amt("us-additional-medicare")).toBe(900);
    expect(r.amt("us-medicare-employer")).toBe(4350);
  });

  it("taxes nothing when income is under the standard deduction", () => {
    expect(run(FED, 15000, "2026-06-01").amt("us-income-tax")).toBe(0);
  });
});

describe("us-federal 2027", () => {
  it("switches brackets, deduction and wage base on 2027-01-01", () => {
    const r = run(FED, 150000, "2027-01-01");
    // taxable 133,400 → $18,549 + 24% × (133,400 − 109,125)
    expect(r.amt("us-income-tax")).toBeCloseTo(18549 + 0.24 * (133400 - 109125), 2); // 24,375
    expect(run(FED, 250000, "2027-01-01").amt("us-social-security")).toBeCloseTo(0.062 * 192300, 2);
    expect(run(FED, 150000, "2026-12-31").amt("us-income-tax")).toBeCloseTo(24734, 2);
    expect(r.stale).toEqual([]);
  });
});
