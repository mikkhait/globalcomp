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
import { run } from "./helpers";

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
