/**
 * Poland 2026 (and the 2027 ceiling), employee on an indefinite employment contract (umowa o prace),
 * single, no children, standard cost of obtaining revenue (KUP) for work in the same town (250 PLN a month),
 * no PPK. Annual liability from the statute, written as arithmetic. The Ministry of Finance wage calculator
 * (https://niskiepodatki-kalkulator.mf.gov.pl/) did not answer from our network on 2026-12-08, so there is no
 * calculator cross-check for Poland yet — the numbers below are derived by hand from:
 *   PIT scale, KUP, solidarity levy: ustawa o PIT art. 27 ust. 1, art. 22 ust. 2 pkt 1, art. 30h
 *     https://www.podatki.gov.pl/podatki-firmowe/pit/informacje-podstawowe/co-jest-opodatkowane/rozliczenie-dochodow-opodatkowanych-skala-podatkowa
 *     (12 % minus 3,600 to 120,000; 10,800 + 32 % above; levy 4 % of income over 1,000,000 after KUP and social contributions)
 *   Rounding of tax base and tax to whole PLN: Ordynacja podatkowa art. 63 § 1.
 *   Employee social: pension 9.76 %, disability 1.5 % (both to the 30x ceiling), sickness 2.45 % (no ceiling);
 *     health 9 % of gross minus the social contributions actually withheld, not deductible from tax
 *     (ZUS: https://www.zus.pl/pracujacy/ubezpieczenie-zdrowotne-w-polsce/podstawa-wymiaru-skladek-na-ubezpieczenie-zdrowotne).
 *   Employer: pension 9.76 %, disability 6.5 % (to the ceiling); accident 1.67 % up to 9 insured, 0.67 % for the IT
 *     group (PKD section J) from 10 insured (ZUS accident guide, stan 1.1.2026); Labour Fund 1.0 %, Solidarity Fund 1.45 %,
 *     FGSP 0.10 % (no ceiling).
 *   Ceiling 2026: 282,600 (Monitor Polski 2025 poz. 1206); 2027: 300,990 (Monitor Polski 2026 poz. 1098).
 */
import { describe, expect, it } from "vitest";
import { ScenarioError } from "../../src/engine/types";
import { run } from "./helpers";

const PL = ["pl"];

describe("pl 2026", () => {
  it("PLN 120,000: income tax, health, social, employer", () => {
    const r = run(PL, 120000, "2026-06-01");
    expect(r.amt("pl-pension")).toBe(11712); // 9.76 %
    expect(r.amt("pl-disability")).toBe(1800); // 1.5 %
    expect(r.amt("pl-sickness")).toBe(2940); // 2.45 %
    // health base 120,000 − 16,452 = 103,548 → 9 % = 9,319.32
    expect(r.amt("pl-health")).toBe(9319.32);
    // tax base 120,000 − 3,000 KUP − 16,452 = 100,548; 12 % = 12,065.76 − 3,600 = 8,465.76 → 8,466
    expect(r.amt("pl-income-tax")).toBe(8466);
    expect(r.has("pl-solidarity-levy")).toBe(false);
    expect(r.amt("pl-pension-employer")).toBe(11712);
    expect(r.amt("pl-disability-employer")).toBe(7800); // 6.5 %
    expect(r.amt("pl-accident")).toBe(804); // 0.67 % (IT group, established employer)
    expect(r.amt("pl-labour-fund")).toBe(1200); // 1.0 %
    expect(r.amt("pl-solidarity-fund")).toBe(1740); // 1.45 %
    expect(r.amt("pl-fgsp")).toBe(120); // 0.10 %
    expect(r.employeeTotal).toBeCloseTo(8466 + 16452 + 9319.32, 2);
  });

  it("PLN 40,000: tax-reducing amount, 12 % band only", () => {
    const r = run(PL, 40000, "2026-06-01");
    // social 3,904 + 600 + 980 = 5,484; base 40,000 − 3,000 − 5,484 = 31,516; 12 % = 3,781.92 − 3,600 = 181.92 → 182
    expect(r.amt("pl-income-tax")).toBe(182);
  });

  it("PLN 30,000: base below the tax-free amount pays no income tax (never negative)", () => {
    // social 2,928 + 450 + 735 = 4,113; base 22,887; 12 % = 2,746.44 < 3,600
    expect(run(PL, 30000, "2026-06-01").amt("pl-income-tax")).toBe(0);
  });

  it("band edge: tax base 119,999 stays in the 12 % band, 120,002 pays 32 % on the 2 above", () => {
    // 142,541: social 19,542.37, base 142,541 − 3,000 − 19,542.37 = 119,998.63 → 119,999; 12 % × 119,999 − 3,600 = 10,799.88 → 10,800
    expect(run(PL, 142541, "2026-06-01").amt("pl-income-tax")).toBe(10800);
    // 142,545: social 19,542.92, base 120,002 → 10,800 + 32 % × 2 = 10,800.64 → 10,801
    expect(run(PL, 142545, "2026-06-01").amt("pl-income-tax")).toBe(10801);
  });

  it("PLN 300,000: 32 % band; pension and disability stop at the 282,600 ceiling", () => {
    const r = run(PL, 300000, "2026-06-01");
    expect(r.amt("pl-pension")).toBe(27581.76); // 9.76 % × 282,600
    expect(r.amt("pl-disability")).toBe(4239); // 1.5 % × 282,600
    expect(r.amt("pl-sickness")).toBe(7350); // 2.45 % × 300,000, no ceiling
    // health base 300,000 − 39,170.76 = 260,829.24 → 9 % = 23,474.6316
    expect(r.amt("pl-health")).toBe(23474.63);
    // base 300,000 − 3,000 − 39,170.76 = 257,829.24 → 257,829; 10,800 + 32 % × 137,829 = 54,905.28 → 54,905
    expect(r.amt("pl-income-tax")).toBe(54905);
    expect(r.amt("pl-pension-employer")).toBe(27581.76);
    expect(r.amt("pl-disability-employer")).toBe(18369); // 6.5 % × 282,600
    expect(r.amt("pl-accident")).toBe(2010); // 0.67 % × 300,000, no ceiling
    expect(r.amt("pl-labour-fund")).toBe(3000); // not capped
    expect(r.amt("pl-solidarity-fund")).toBe(4350);
    expect(r.amt("pl-fgsp")).toBe(300);
  });

  it("ceiling edge: pension is the same at 282,600 and 282,601; sickness keeps growing", () => {
    expect(run(PL, 282600, "2026-06-01").amt("pl-pension")).toBe(27581.76);
    expect(run(PL, 282601, "2026-06-01").amt("pl-pension")).toBe(27581.76);
    expect(run(PL, 282601, "2026-06-01").amt("pl-sickness")).toBeCloseTo(6923.72, 2); // 2.45 % × 282,601
  });

  it("solidarity levy: 4 % of the income over 1,000,000 after KUP and social contributions", () => {
    const r = run(PL, 1500000, "2026-06-01");
    // social 27,581.76 + 4,239 + 36,750 = 68,570.76; base 1,500,000 − 3,000 − 68,570.76 = 1,428,429.24 → 1,428,429
    // PIT 10,800 + 32 % × 1,308,429 = 429,497.28 → 429,497; levy 4 % × 428,429 = 17,137.16 → 17,137
    expect(r.amt("pl-income-tax")).toBe(429497);
    expect(r.amt("pl-solidarity-levy")).toBe(17137);
  });

  it("small employers (up to 9 insured) pay the flat 1.67 % accident rate", () => {
    expect(run(PL, 120000, "2026-06-01", "small").amt("pl-accident")).toBe(2004);
  });

  it("lists PPK as not modelled", () => {
    expect(run(PL, 120000, "2026-06-01").lines.notModelled.map((n) => n.id)).toContain("pl-ppk");
  });

  it("no rules before 2026", () => {
    expect(() => run(PL, 120000, "2025-12-31")).toThrow(ScenarioError);
  });
});

describe("pl 2027", () => {
  it("switches on 2027-01-01 with the 300,990 ceiling; the PIT scale is unchanged", () => {
    const r = run(PL, 300000, "2027-01-01");
    expect(r.rulesUsed[0]!.effectiveFrom).toBe("2027-01-01");
    expect(r.amt("pl-pension")).toBe(29280); // 9.76 % × 300,000 — under the new ceiling
    expect(run(PL, 400000, "2027-01-01").amt("pl-pension")).toBeCloseTo(0.0976 * 300990, 2);
  });
  it("is flagged stale once 2028 is due", () => {
    expect(run(PL, 120000, "2028-01-01").stale.map((s) => s.component)).toEqual(["pl"]);
  });
});
