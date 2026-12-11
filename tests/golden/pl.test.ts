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
import { toMinor } from "../../src/engine/money";
import { netMinor, run, withBonus } from "./helpers";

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

/**
 * Bonus (design spec section 5), Poland, umowa o prace. Hand-worked from the statute written as arithmetic (see the header),
 * by an independent Decimal calculation (no engine code). The bonus is part of the annual przychod: it is in the base of every
 * contribution (pension and disability up to the 282,600 ceiling), reduces the tax base through the social contributions it
 * adds, and is taxed on the same 12 % / 32 % scale. A one-off bonus is taxed in the month it is paid, but the annual liability
 * is the same; the 30x ceiling is annual here.
 *
 * Plain engineer L4 at P50: base PLN 216,300 + 10 % bonus 21,630 = PLN 237,930, below the ceiling. Social 23,221.97 + 3,568.95 +
 *  5,829.29 = 32,620.21; health 9 % × (237,930 − 32,620.21) = 18,477.88; tax base 237,930 − 3,000 − 32,620.21 = 202,309.79 → 202,310;
 *  tax 10,800 + 32 % × (202,310 − 120,000) = 37,139.20 → 37,139. At base: social 29,654.73, base 183,645, tax 31,166, so the bonus adds
 *  5,973 = 32 % × (21,630 − the extra 2,965.48 of contributions) = 5,972.6, rounded as the statute rounds the base and the tax.
 *  Employer: pension 9.76 % = 23,221.97, disability 6.5 % = 15,465.45, accident 0.67 % = 1,594.13, Labour Fund 1 % = 2,379.30,
 *  Solidarity Fund 1.45 % = 3,449.99, FGSP 0.10 % = 237.93.
 *
 * Bonus across the 282,600 ceiling: base PLN 260,000 + 10 % = PLN 286,000. Pension 9.76 % × 282,600 = 27,581.76 (base 9.76 % × 260,000 =
 *  25,376) and disability 1.5 % × 282,600 = 4,239 (base 3,900) stop at the ceiling; sickness 2.45 % × 286,000 = 7,007 (base 6,370) and
 *  health 9 % × (286,000 − 38,827.76) = 22,245.50 (base 20,191.86) do not. Tax base 286,000 − 3,000 − 38,827.76 = 244,172.24 → 244,172; tax
 *  10,800 + 32 % × (244,172 − 120,000) = 50,535.04 → 50,535 (base: social 35,646, tax base 221,354, tax 43,233). Employer pension
 *  27,581.76, disability 6.5 % × 282,600 = 18,369 (base 16,900), accident 0.67 % × 286,000 = 1,916.20, Labour Fund 1 % = 2,860.
 */
describe("pl 2026 — 10 % bonus on an L4 P50 base of PLN 216,300", () => {
  const D = "2026-06-01";

  it("the bonus is added to annual gross and the take-home is gross minus the hand-worked chain", () => {
    const b = withBonus("pl", 216300, 10, D);
    expect(b.gross).toBe(toMinor(237930));
    expect(b.employee.net).toBe(netMinor(237930, [37139, 23221.97, 3568.95, 5829.29, 18477.88]));
  });

  it("the bonus is taxed on the ordinary 32 % scale, net of the contributions it adds", () => {
    const r = run(PL, 237930, D);
    const r0 = run(PL, 216300, D);
    expect(r0.amt("pl-income-tax")).toBe(31166);
    expect(r.amt("pl-income-tax")).toBe(37139);
    expect(r.amt("pl-income-tax") - r0.amt("pl-income-tax")).toBe(5973);
    expect(r.has("pl-solidarity-levy")).toBe(false);
    expect(r.amt("pl-pension")).toBe(23221.97);
    expect(r.amt("pl-disability")).toBe(3568.95);
    expect(r.amt("pl-sickness")).toBe(5829.29);
    expect(r.amt("pl-health")).toBe(18477.88);
    expect(r0.amt("pl-health")).toBe(16798.07);
  });

  it("employer contributions on the whole bonus", () => {
    const r = run(PL, 237930, D);
    expect(r.amt("pl-pension-employer")).toBe(23221.97);
    expect(r.amt("pl-disability-employer")).toBe(15465.45);
    expect(r.amt("pl-accident")).toBe(1594.13);
    expect(r.amt("pl-labour-fund")).toBe(2379.3);
    expect(r.amt("pl-solidarity-fund")).toBe(3449.99);
    expect(r.amt("pl-fgsp")).toBe(237.93);
  });
});

describe("pl 2026 — 10 % bonus that crosses the 282,600 ceiling", () => {
  const D = "2026-06-01";

  it("PLN 260,000 + 10 % = 286,000: pension and disability stop at the ceiling; sickness, health and the funds do not", () => {
    const b = withBonus("pl", 260000, 10, D);
    expect(b.gross).toBe(toMinor(286000));
    expect(b.employee.net).toBe(netMinor(286000, [50535, 27581.76, 4239, 7007, 22245.5]));
    const r = run(PL, 286000, D);
    const r0 = run(PL, 260000, D);
    expect(r0.amt("pl-pension")).toBe(25376);
    expect(r.amt("pl-pension")).toBe(27581.76);
    expect(r0.amt("pl-disability")).toBe(3900);
    expect(r.amt("pl-disability")).toBe(4239);
    expect(r0.amt("pl-sickness")).toBe(6370);
    expect(r.amt("pl-sickness")).toBe(7007);
    expect(r0.amt("pl-health")).toBe(20191.86);
    expect(r.amt("pl-health")).toBe(22245.5);
    expect(r0.amt("pl-income-tax")).toBe(43233);
    expect(r.amt("pl-income-tax")).toBe(50535);
    expect(r.amt("pl-pension-employer")).toBe(27581.76);
    expect(r0.amt("pl-disability-employer")).toBe(16900);
    expect(r.amt("pl-disability-employer")).toBe(18369);
    expect(r.amt("pl-accident")).toBe(1916.2);
    expect(r.amt("pl-labour-fund")).toBe(2860);
  });
});
