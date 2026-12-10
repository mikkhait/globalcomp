/**
 * Slovakia 2026, employee on an indefinite contract, single, no children, resident, annual liability, pay spread evenly
 * over the year (the monthly assessment-base ceiling becomes 12 x the monthly ceiling).
 *
 * No official employee calculator exists (the Financial Directorate's "vypocet preddavkov pre FO" is for self-employed
 * advances; Socialna poistovna's calculators cover self-employed and voluntarily insured only), so expectations are the
 * statute written as arithmetic, produced by an independent Decimal model, from:
 *   Income tax: zakon 595/2003 §5(8) (base = pay minus the insurance the employee pays), §11(2) (non-taxable part
 *     21.0 x living minimum up to 91.8 x, then 51.6 x minus a third of the base, never below zero), §15 (19 % to
 *     154.8 x, 25 % to 212.4 x, 30 % to 264 x, 35 % above), §47 (two decimals, half up); living minimum 284.13 (valid
 *     1 Jan 2026: Socialna poistovna notice) -> 43,983.32 / 60,349.21 / 75,010.32 (Financial Directorate 34/DZPaU/2025/I).
 *   Employee: sickness 1.4 %, old-age 4 %, disability 3 %, unemployment 1 % (zakon 461/2003 §130-136) up to 16,764 a month
 *     (Socialna poistovna table 1 Jan 2026), each rounded down to the cent; health 5 % of the whole pay (zakon 580/2004
 *     §12(1)(a), §13(1)), rounded down.
 *   Employer: the same funds 1.4 + 14 + 3 + 1 (0.5 + 0.5 support financing) + 0.25 guarantee + 4.75 reserve up to the monthly
 *     ceiling, accident 0.8 % and health 11 % (zakon 580/2004 §38ezk, 2026-2027) on the whole pay.
 */
import { describe, expect, it } from "vitest";
import { ScenarioError } from "../../src/engine/types";
import { run } from "./helpers";

const SK = ["sk"];

describe("sk 2026 — income tax", () => {
  const cases: [number, number, string][] = [
    // gross, tax, working
    [8000, 167.44, "base 6,848 − non-taxable 5,966.73 = 881.27 × 19 %"],
    [20000, 2119.12, "base 17,120 − 5,966.73 = 11,153.27 × 19 %"],
    [30000, 3745.52, "base 25,680 − 5,966.73 = 19,713.27 × 19 %"],
    [45000, 6972.79, "base 38,520; non-taxable 14,661.11 − 38,520/3 = 1,821.11; 36,698.89 × 19 %"],
    [70000, 12341.0, "base 59,920, no non-taxable part: 19 % × 43,983.32 + 25 % × 15,936.68"],
    [100000, 20553.02, "base 85,600: 8,356.83 + 4,091.47 + 4,398.33 + 35 % × 10,589.68"],
    [250000, 67099.6, "social capped at 201,168; base 218,590.21; 35 % above 75,010.32"],
  ];
  for (const [gross, tax, working] of cases) {
    it(`€${gross.toLocaleString("en")}: tax ${tax} (${working})`, () => {
      expect(run(SK, gross, "2026-06-01").amt("sk-income-tax")).toBe(tax);
    });
  }
});

describe("sk 2026 — where the non-taxable part starts to fall (base 91.8 x 284.13 = 26,083.13)", () => {
  it("€30,470: base 26,082.32 is still at the flat 5,966.73", () => {
    expect(run(SK, 30470, "2026-06-01").amt("sk-income-tax")).toBe(3821.96); // (26,082.32 − 5,966.73) × 19 %
  });
  it("€30,490: base 26,099.44 → non-taxable 14,661.11 − 8,699.81 = 5,961.30", () => {
    expect(run(SK, 30490, "2026-06-01").amt("sk-income-tax")).toBe(3826.25); // (26,099.44 − 5,961.30) × 19 %
  });
});

describe("sk 2026 — contributions", () => {
  it("€100,000: employee 9.4 % + 5 % health, employer 25.2 % + 11 % health", () => {
    const r = run(SK, 100000, "2026-06-01");
    expect(r.amt("sk-sickness")).toBe(1400);
    expect(r.amt("sk-old-age")).toBe(4000);
    expect(r.amt("sk-disability")).toBe(3000);
    expect(r.amt("sk-unemployment")).toBe(1000);
    expect(r.amt("sk-health")).toBe(5000);
    expect(r.amt("sk-sickness-employer")).toBe(1400);
    expect(r.amt("sk-old-age-employer")).toBe(14000);
    expect(r.amt("sk-disability-employer")).toBe(3000);
    expect(r.amt("sk-unemployment-employer")).toBe(1000);
    expect(r.amt("sk-guarantee-employer")).toBe(250);
    expect(r.amt("sk-reserve-fund")).toBe(4750);
    expect(r.amt("sk-accident-employer")).toBe(800);
    expect(r.amt("sk-health-employer")).toBe(11000);
    expect(r.employerTotal).toBe(36200); // 36.2 %
  });

  it("€250,000: the funds stop at the monthly ceiling × 12 = 201,168; accident and health do not", () => {
    const r = run(SK, 250000, "2026-06-01");
    expect(r.amt("sk-sickness")).toBe(2816.35); // 1.4 % × 201,168 = 2,816.352, rounded down
    expect(r.amt("sk-old-age")).toBe(8046.72);
    expect(r.amt("sk-disability")).toBe(6035.04);
    expect(r.amt("sk-unemployment")).toBe(2011.68);
    expect(r.amt("sk-health")).toBe(12500);
    expect(r.amt("sk-old-age-employer")).toBe(28163.52);
    expect(r.amt("sk-reserve-fund")).toBe(9555.48);
    expect(r.amt("sk-accident-employer")).toBe(2000);
    expect(r.amt("sk-health-employer")).toBe(27500);
    expect(r.employerTotal).toBe(78584.99);
  });

  it("ceiling edge: funds equal at 201,168 and 201,169; health keeps growing", () => {
    const a = run(SK, 201168, "2026-06-01");
    const b = run(SK, 201169, "2026-06-01");
    expect(b.amt("sk-old-age")).toBe(a.amt("sk-old-age"));
    expect(b.amt("sk-health")).toBeGreaterThan(a.amt("sk-health"));
  });

  it("no rules before 2026", () => {
    expect(() => run(SK, 50000, "2025-12-31")).toThrow(ScenarioError);
  });
});

describe("sk 2027 (living minimum 295.22, monthly ceiling 17,820)", () => {
  it("switches on 2027-01-01: bands 45,700.06 / 62,704.73 / 77,938.08 and non-taxable part 6,199.62", () => {
    const r = run(SK, 100000, "2027-01-01");
    expect(r.rulesUsed[0]!.effectiveFrom).toBe("2027-01-01");
    // base 85,600: 19 % × 45,700.06 + 25 % × 17,004.67 + 30 % × 15,233.35 + 35 % × 7,661.92 = 20,185.86
    expect(r.amt("sk-income-tax")).toBe(20185.86);
    expect(run(SK, 20000, "2027-01-01").amt("sk-income-tax")).toBe(2074.87); // (17,120 − 6,199.62) × 19 %
    expect(run(SK, 250000, "2027-01-01").amt("sk-old-age")).toBe(8553.6); // 4 % × 213,840 (17,820 × 12)
  });
  it("is flagged stale once 2028 is due", () => {
    expect(run(SK, 50000, "2028-01-01").stale.map((s) => s.component)).toEqual(["sk"]);
  });
});
