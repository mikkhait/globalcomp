/**
 * New York State + New York City resident, single. Hand-computed from:
 *  NY Tax Law §601(c)(1)(B)(vii)/(viii) schedules and §601(d-5)/(d-6) recapture —
 *    https://www.nysenate.gov/legislation/laws/TAX/601 (see research/…/ny-recapture.md)
 *  NY standard deduction (single) $8,000 — Tax Law §614
 *  NYC: 2025 IT-201-I resident schedule (2026 unpublished) — https://www.tax.ny.gov/pdf/2025/inc/it201i_2025.pdf
 *  PFL 0.432% max $411.91 (2026), 0.452% max $451.81 (2027) — https://paidfamilyleave.ny.gov/2026, /2027
 *  SDI 0.5% max $0.60/week — WCL §209
 */
import { describe, expect, it } from "vitest";
import { toMinor } from "../../src/engine/money";
import { netMinor, run, withBonus } from "./helpers";

const NY = ["us-federal", "us-ny"];

describe("us-ny 2026", () => {
  it("$60,000: below recapture; NYS, NYC, PFL, SDI", () => {
    const r = run(NY, 60000, "2026-06-01");
    // NY taxable 52,000 → $586 + 5.40% × (52,000 − 13,900)
    expect(r.amt("ny-income-tax")).toBeCloseTo(586 + 0.054 * (52000 - 13900), 2); // 2,643.40
    expect(r.has("ny-recapture")).toBe(false);
    expect(r.amt("nyc-income-tax")).toBeCloseTo(1813 + 0.03876 * (52000 - 50000), 2); // 1,890.52
    expect(r.amt("ny-pfl")).toBeCloseTo(0.00432 * 60000, 2); // 259.20
    expect(r.amt("ny-sdi")).toBe(31.2);
  });

  it("$150,000: recapture phases in from NYAGI $107,650", () => {
    const r = run(NY, 150000, "2026-06-01");
    expect(r.amt("ny-income-tax")).toBeCloseTo(4191 + 0.059 * (142000 - 80650), 2); // 7,810.65
    expect(r.amt("ny-recapture")).toBeCloseTo(567 * ((150000 - 107650) / 50000), 2); // 480.25
    expect(r.amt("ny-pfl")).toBe(411.91); // capped
  });

  it("$300,000: fully phased recapture equals the flat 6.85% rate", () => {
    const r = run(NY, 300000, "2026-06-01");
    const table = 12141 + 0.0685 * (292000 - 215400);
    expect(r.amt("ny-income-tax")).toBeCloseTo(table, 2);
    expect(r.amt("ny-recapture")).toBeCloseTo(567 + 2047, 2);
    expect(Math.abs(r.amt("ny-income-tax") + r.amt("ny-recapture") - 0.0685 * 292000)).toBeLessThan(1); // statutory bases are whole dollars
  });

  it("employer: UI on $17,600 and MCTMT by employer size", () => {
    expect(run(NY, 150000, "2026-06-01").amt("ny-ui")).toBeCloseTo(0.034 * 17600, 2); // 598.40
    expect(run(NY, 150000, "2026-06-01").amt("ny-mctmt")).toBe(900);
    expect(run(NY, 150000, "2026-06-01", "small").amt("ny-mctmt")).toBeCloseTo(82.5, 2);
  });
});

describe("us-ny 2027", () => {
  it("$150,000: 2027 schedule and recapture; PFL 0.452%", () => {
    const r = run(NY, 150000, "2027-03-01");
    expect(r.amt("ny-income-tax")).toBeCloseTo(4110 + 0.058 * (142000 - 80650), 2); // 7,668.30
    expect(r.amt("ny-recapture")).toBeCloseTo(568 * ((150000 - 107650) / 50000), 2); // 481.10
    expect(r.amt("ny-pfl")).toBe(451.81);
    expect(r.stale).toEqual([]);
  });
});

/**
 * Bonus (design spec section 5): plain engineer L4 at P50, base $180,250, 10 % bonus $18,025, annual gross $198,275 (NY
 * taxable 198,275 − 8,000 = 190,275). Hand-worked by an independent Decimal calculation from the tables cited above
 * (no engine code), each line rounded to the cent; "at base" is the same arithmetic at $180,250 without the bonus.
 *  Federal: 36,320 (24 % band; the bonus adds 24 % × 18,025 = 4,326, not the 22 % flat supplemental withholding rate).
 *  NYS: 4,191 + 5.9 % × (190,275 − 80,650) = 10,658.88; at base 9,595.40, so the bonus adds 5.9 % × 18,025 = 1,063.48.
 *  Recapture: NYAGI is already past 107,650 + 50,000 at base, so the 567 benefit recapture is fully phased in both with
 *    and without the bonus and the bonus adds nothing to it.
 *  NYC: 1,813 + 3.876 % × (190,275 − 50,000) = 7,250.06; at base 6,551.41, so the bonus adds 3.876 % × 18,025 = 698.65.
 *  Caps: Social Security 6.2 % × 184,500 = 11,439 (base 11,175.50 → +263.50); PFL 0.432 % is capped at 411.91 at base
 *    already (0.432 % × 180,250 = 778.68); SDI is the $31.20 maximum; NY UI is capped at the $17,600 wage base: 598.40.
 *  MCTMT (established employer, 0.6 % of payroll, no cap): 0.6 % × 198,275 = 1,189.65; at base 1,081.50.
 */
describe("us-ny 2026 — 10 % bonus on an L4 P50 base of $180,250", () => {
  const D = "2026-06-01";
  const BASE = 180250;
  const GROSS = 198275;

  it("the bonus is added to annual gross and the take-home is gross minus the hand-worked chain", () => {
    const b = withBonus("us-ny", BASE, 10, D);
    expect(b.gross).toBe(toMinor(GROSS));
    expect(b.employee.net).toBe(netMinor(GROSS, [36320, 10658.88, 567, 7250.06, 11439, 2874.99, 411.91, 31.2]));
  });

  it("federal, NYS and NYC income tax take the bonus at the ordinary marginal rates", () => {
    const r = run(NY, GROSS, D);
    const r0 = run(NY, BASE, D);
    expect(r.amt("us-income-tax")).toBe(36320);
    expect(r.amt("us-income-tax") - r0.amt("us-income-tax")).toBeCloseTo(0.24 * 18025, 2); // 4,326
    expect(r.amt("ny-income-tax")).toBe(10658.88);
    expect(r.amt("ny-income-tax") - r0.amt("ny-income-tax")).toBeCloseTo(0.059 * 18025, 1); // 1,063.48
    expect(r.amt("nyc-income-tax")).toBe(7250.06);
    expect(r.amt("nyc-income-tax") - r0.amt("nyc-income-tax")).toBeCloseTo(0.03876 * 18025, 1); // 698.65
    expect(r.amt("ny-recapture")).toBe(567);
    expect(r0.amt("ny-recapture")).toBe(567);
  });

  it("the bonus pushes Social Security into its wage base; PFL, SDI and NY UI sit at their caps", () => {
    const r = run(NY, GROSS, D);
    const r0 = run(NY, BASE, D);
    expect(r.amt("us-social-security")).toBe(11439);
    expect(r.amt("us-social-security") - r0.amt("us-social-security")).toBe(263.5);
    expect(r.amt("us-medicare")).toBe(2874.99);
    expect(r.has("us-additional-medicare")).toBe(false);
    expect(r0.amt("ny-pfl")).toBe(411.91);
    expect(r.amt("ny-pfl")).toBe(411.91);
    expect(r.amt("ny-sdi")).toBe(31.2);
    expect(r.amt("ny-ui")).toBe(598.4);
  });

  it("MCTMT, an uncapped payroll tax, grows with the bonus", () => {
    expect(run(NY, GROSS, D).amt("ny-mctmt")).toBe(1189.65);
    expect(run(NY, BASE, D).amt("ny-mctmt")).toBe(1081.5);
  });
});
