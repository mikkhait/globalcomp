/**
 * Germany 2026, employee, tax class I, no children (childless care surcharge applies), no church tax,
 * statutory health insurance at the BMG average Zusatzbeitrag (2.9 %), not in Saxony.
 *
 * Income tax + Solidaritaetszuschlag: BMF "Lohn- und Einkommensteuerrechner", Berechnung der Lohnsteuer 2026
 *   https://www.bmf-steuerrechner.de/bl/bl2026/eingabeformbl2026.xhtml
 *   (inputs: Jahr, Steuerklasse 1, 0 Kinderfreibetraege, keine Kirchensteuer, gesetzliche RV/AloV/KV,
 *    Zusatzbeitragssatz 2,90 %, Pflegeversicherung "mit Zuschlag"; run 2026-12-08). The calculator implements
 *   the BMF Programmablaufplan 2026 (BMF letter 12.11.2025, BStBl I S. 1948).
 *   Lohnsteuer / Soli: 20,000 -> 380 / 0; 30,000 -> 2,248 / 0; 50,000 -> 6,788 / 0; 69,750 -> 12,137 / 0;
 *   80,000 -> 15,694 / 0; 101,400 -> 23,781 / 408.28; 120,000 -> 31,593 / 1,337.91;
 *   250,000 -> 86,193 / 4,740.61; 300,000 -> 107,310 / 5,902.05; 16,000 -> 0 / 0; 24,000 -> 1,058 / 0;
 *   40,000 -> 4,407 / 0; 60,000 -> 9,389 / 0; 85,000 -> 17,538 / 0; 88,000 -> 18,676 / 0; 92,000 -> 20,200 / 0;
 *   95,000 -> 21,343 / 118.16; 98,000 -> 22,486 / 254.18; 110,000 -> 27,393 / 838.11.
 * Social contributions: statutory rates and ceilings, written as arithmetic:
 *   RV 9.3 %/9.3 % and AV 1.3 %/1.3 % up to 101,400; KV 7.3 % + 1.45 % (half of 2.9 %) each side and
 *   PV 1.8 % each side (+0.6 % employee, childless) up to 69,750; Insolvenzgeldumlage 0.15 % employer only
 *   (SGB VI §158, SGB III §341, SGB V §241/§242a, SGB XI §55, SVBezGrV 2026).
 */
import { describe, expect, it } from "vitest";
import { tariff, type DeParams } from "../../src/engine/jurisdictions/de";
import { ScenarioError } from "../../src/engine/types";
import { toMinor } from "../../src/engine/money";
import { ds, netMinor, run, withBonus } from "./helpers";

const DE = ["de"];

describe("de 2026 — Lohnsteuer and Solidaritaetszuschlag vs the BMF calculator", () => {
  const cases: [number, number, number][] = [
    [16000, 0, 0],
    [20000, 380, 0],
    [24000, 1058, 0],
    [30000, 2248, 0],
    [40000, 4407, 0],
    [50000, 6788, 0],
    [60000, 9389, 0],
    [69750, 12137, 0],
    [80000, 15694, 0],
    [85000, 17538, 0],
    [88000, 18676, 0],
    [92000, 20200, 0],
    [95000, 21343, 118.16],
    [98000, 22486, 254.18],
    [110000, 27393, 838.11],
    [101400, 23781, 408.28],
    [120000, 31593, 1337.91],
    [250000, 86193, 4740.61],
    [300000, 107310, 5902.05],
  ];
  for (const [gross, tax, soli] of cases) {
    it(`€${gross.toLocaleString("en")}: Lohnsteuer ${tax}, Soli ${soli}`, () => {
      const r = run(DE, gross, "2026-06-01");
      expect(r.amt("de-income-tax")).toBe(tax);
      expect(r.amt("de-solidarity")).toBe(soli);
    });
  }
});

/**
 * § 32a Abs. 1 EStG (from 2026), https://www.gesetze-im-internet.de/estg/__32a.html — the statute's formulas written
 * out in floating point, independent of the YAML numbers and of the engine's integer arithmetic. The engine may differ
 * only where the float result sits within 1e-6 of a whole euro (the statute floors the result).
 */
describe("de 2026 — § 32a tariff against the statute text", () => {
  const statute = (x: number): number => {
    if (x <= 12348) return 0;
    if (x <= 17799) {
      const y = (x - 12348) / 10000;
      return (914.51 * y + 1400) * y;
    }
    if (x <= 69878) {
      const z = (x - 17799) / 10000;
      return (173.1 * z + 2397) * z + 1034.87;
    }
    if (x <= 277825) return 0.42 * x - 11135.63;
    return 0.45 * x - 19470.38;
  };
  const params = (ds.componentRules.get("de")![0]!.params as DeParams).tax.tariff;

  it("agrees with the statute at every whole-euro taxable income in every zone", () => {
    const off: string[] = [];
    for (let x = 12000; x <= 300000; x += 1) {
      const exact = statute(x);
      if (Math.abs(exact - Math.round(exact)) < 1e-6) continue; // floor is ambiguous in float
      if (tariff(x, params) !== Math.floor(exact)) off.push(`${x}: engine ${tariff(x, params)}, statute ${Math.floor(exact)}`);
    }
    expect(off).toEqual([]);
  });

  it("is continuous at the zone edges the statute names", () => {
    expect(tariff(12348, params)).toBe(0); // Grundfreibetrag
    expect(tariff(12349, params)).toBe(0); // (914.51 × 0.0001 + 1400) × 0.0001 = 0.14 → 0
    expect(tariff(17799, params)).toBe(Math.floor(statute(17799)));
    expect(tariff(17800, params)).toBe(Math.floor(statute(17800)));
    expect(tariff(69878, params)).toBe(Math.floor(statute(69878)));
    expect(tariff(69879, params)).toBe(Math.floor(statute(69879)));
    expect(tariff(277825, params)).toBe(Math.floor(statute(277825)));
    expect(tariff(277826, params)).toBe(Math.floor(statute(277826)));
  });
});

describe("de 2026 — social contributions", () => {
  it("€80,000: pension/unemployment to the 101,400 ceiling, health/care capped at 69,750", () => {
    const r = run(DE, 80000, "2026-06-01");
    expect(r.amt("de-pension")).toBe(7440); // 80,000 × 9.3 %
    expect(r.amt("de-unemployment")).toBe(1040); // 80,000 × 1.3 %
    expect(r.amt("de-health")).toBe(6103.13); // 69,750 × 8.75 % (7.3 % + 1.45 %) = 6,103.125, rounded half away from zero
    expect(r.amt("de-care")).toBe(1674); // 69,750 × 2.4 % (1.8 % + 0.6 % childless)
    expect(r.amt("de-pension-employer")).toBe(7440);
    expect(r.amt("de-unemployment-employer")).toBe(1040);
    expect(r.amt("de-health-employer")).toBe(6103.13);
    expect(r.amt("de-care-employer")).toBe(1255.5); // 69,750 × 1.8 %
    expect(r.amt("de-insolvency-levy")).toBe(120); // 80,000 × 0.15 %
  });

  it("caps: pension at 101,400 and €1 above; health at 69,750 and €1 above", () => {
    expect(run(DE, 101400, "2026-06-01").amt("de-pension")).toBeCloseTo(9430.2, 2);
    expect(run(DE, 101401, "2026-06-01").amt("de-pension")).toBeCloseTo(9430.2, 2);
    expect(run(DE, 101401, "2026-06-01").amt("de-insolvency-levy")).toBeCloseTo(152.1, 2); // 101,400 × 0.15 %
    expect(run(DE, 69750, "2026-06-01").amt("de-health")).toBeCloseTo(run(DE, 69751, "2026-06-01").amt("de-health"), 2);
  });

  it("lists the employer-specific costs it does not model", () => {
    const ids = run(DE, 80000, "2026-06-01").lines.notModelled.map((n) => n.id);
    expect(ids).toEqual(expect.arrayContaining(["de-accident-insurance", "de-u1-u2", "de-church-tax"]));
  });
});

describe("de effective dating", () => {
  it("has no 2027 file: the income-tax reform is a bill, so 2027 is flagged stale", () => {
    const r = run(DE, 80000, "2027-03-01");
    expect(r.rulesUsed[0]!.effectiveFrom).toBe("2026-01-01");
    expect(r.stale.map((s) => s.component)).toEqual(["de"]);
  });
  it("has no rules before 2026", () => {
    expect(() => run(DE, 80000, "2025-12-31")).toThrow(ScenarioError);
  });
});

/**
 * Bonus (design spec section 5). Lohnsteuer and Solidaritaetszuschlag are the BMF calculator's own results for 2026
 * (same inputs as the header: Steuerklasse 1, 0 Kinderfreibetraege, no Kirchensteuer, gesetzliche RV/AloV/KV, Zusatzbeitragssatz
 * 2,90 %, Pflegeversicherung mit Zuschlag; Jahresbruttolohn = base plus bonus; run 2026-12-10):
 *   127,462.50 -> 34,727 / 1,710.86;  115,875 -> 29,860 / 1,131.69;  104,500 -> 25,083 / 563.22;
 *   95,000 -> 21,343 / 118.16;  71,500 -> 12,723 / 0;  65,000 -> 10,772 / 0.
 * Social contributions are the statutory rates and ceilings written as arithmetic (see header). The bonus is part of the
 * annual Bruttolohn; it is taxed at the ordinary tariff and counts against the Beitragsbemessungsgrenzen. The model spreads pay
 * evenly over the year, so a bonus paid in a single month (where the monthly ceilings and the BMF "sonstige Bezuege" annual
 * method would apply) is not modelled; the annual liability on the full-year basis is what is pinned here.
 *
 * Plain engineer L4 at P50: base EUR 115,875 + 10 % bonus 11,587.50 = EUR 127,462.50. Both are above every ceiling, so the bonus
 * adds no social contribution (RV/AV at 101,400: 9.3 % -> 9,430.20, 1.3 % -> 1,318.20; KV 8.75 % × 69,750 = 6,103.13; PV
 * 2.4 % × 69,750 = 1,674) and is taxed in the 42 % zone: 34,727 − 29,860 = 4,867 = 42 % × 11,587.50 (4,866.75, floored tariff).
 *
 * Bonus across the RV/AV ceiling: base EUR 95,000 + 10 % = EUR 104,500. RV 9.3 % × 101,400 = 9,430.20 (base 9.3 % × 95,000 = 8,835),
 * AV 1,318.20 (base 1,235), Insolvenzgeldumlage 0.15 % × 101,400 = 152.10 (base 142.50); KV and PV are at their ceiling at both.
 *
 * Bonus across the KV/PV ceiling: base EUR 65,000 + 10 % = EUR 71,500. KV 8.75 % × 69,750 = 6,103.13 (base 8.75 % × 65,000 = 5,687.50),
 * PV 2.4 % × 69,750 = 1,674 (base 1,560), employer PV 1.8 % × 69,750 = 1,255.50 (base 1,170); RV 9.3 % × 71,500 = 6,649.50,
 * AV 1.3 % × 71,500 = 929.50 (base 6,045 and 845).
 */
describe("de 2026 — 10 % bonus on an L4 P50 base of EUR 115,875", () => {
  const D = "2026-06-01";

  it("the bonus is added to annual gross and the take-home is gross minus the hand-worked chain", () => {
    const b = withBonus("de", 115875, 10, D);
    expect(b.gross).toBe(toMinor(127462.5));
    expect(b.employee.net).toBe(netMinor(127462.5, [34727, 1710.86, 9430.2, 1318.2, 6103.13, 1674]));
  });

  it("Lohnsteuer and Soli match the BMF calculator; the bonus is taxed in the 42 % zone, not at a bonus rate", () => {
    const r = run(DE, 127462.5, D);
    expect(r.amt("de-income-tax")).toBe(34727);
    expect(r.amt("de-solidarity")).toBe(1710.86);
    const r0 = run(DE, 115875, D);
    expect(r0.amt("de-income-tax")).toBe(29860);
    expect(r0.amt("de-solidarity")).toBe(1131.69);
    expect(Math.abs(r.amt("de-income-tax") - r0.amt("de-income-tax") - 0.42 * 11587.5)).toBeLessThan(1);
  });

  it("every contribution is at its ceiling, so the bonus adds none", () => {
    const r = run(DE, 127462.5, D);
    const r0 = run(DE, 115875, D);
    expect(r.amt("de-pension")).toBe(9430.2);
    expect(r.amt("de-unemployment")).toBe(1318.2);
    expect(r.amt("de-health")).toBe(6103.13);
    expect(r.amt("de-care")).toBe(1674);
    expect(r.amt("de-pension-employer")).toBe(9430.2);
    expect(r.amt("de-unemployment-employer")).toBe(1318.2);
    expect(r.amt("de-health-employer")).toBe(6103.13);
    expect(r.amt("de-care-employer")).toBe(1255.5);
    expect(r.amt("de-insolvency-levy")).toBe(152.1);
    for (const id of ["de-pension", "de-unemployment", "de-health", "de-care", "de-insolvency-levy"]) expect(r.amt(id)).toBe(r0.amt(id));
  });
});

describe("de 2026 — 10 % bonus that crosses a contribution ceiling", () => {
  const D = "2026-06-01";

  it("EUR 95,000 + 10 % = 104,500: pension and unemployment reach the 101,400 ceiling", () => {
    const b = withBonus("de", 95000, 10, D);
    expect(b.gross).toBe(toMinor(104500));
    expect(b.employee.net).toBe(netMinor(104500, [25083, 563.22, 9430.2, 1318.2, 6103.13, 1674]));
    const r = run(DE, 104500, D);
    const r0 = run(DE, 95000, D);
    expect(r0.amt("de-income-tax")).toBe(21343);
    expect(r0.amt("de-solidarity")).toBe(118.16);
    expect(r.amt("de-income-tax")).toBe(25083);
    expect(r.amt("de-solidarity")).toBe(563.22);
    expect(r0.amt("de-pension")).toBe(8835);
    expect(r.amt("de-pension")).toBe(9430.2);
    expect(r0.amt("de-unemployment")).toBe(1235);
    expect(r.amt("de-unemployment")).toBe(1318.2);
    expect(r0.amt("de-insolvency-levy")).toBe(142.5);
    expect(r.amt("de-insolvency-levy")).toBe(152.1);
    expect(r.amt("de-health")).toBe(r0.amt("de-health"));
    expect(r.amt("de-care")).toBe(r0.amt("de-care"));
  });

  it("EUR 65,000 + 10 % = 71,500: health and care reach the 69,750 ceiling while pension keeps growing", () => {
    const b = withBonus("de", 65000, 10, D);
    expect(b.gross).toBe(toMinor(71500));
    expect(b.employee.net).toBe(netMinor(71500, [12723, 0, 6649.5, 929.5, 6103.13, 1674]));
    const r = run(DE, 71500, D);
    const r0 = run(DE, 65000, D);
    expect(r0.amt("de-income-tax")).toBe(10772);
    expect(r.amt("de-income-tax")).toBe(12723);
    expect(r.has("de-solidarity") ? r.amt("de-solidarity") : 0).toBe(0);
    expect(r0.amt("de-health")).toBe(5687.5);
    expect(r.amt("de-health")).toBe(6103.13);
    expect(r0.amt("de-care")).toBe(1560);
    expect(r.amt("de-care")).toBe(1674);
    expect(r0.amt("de-care-employer")).toBe(1170);
    expect(r.amt("de-care-employer")).toBe(1255.5);
    expect(r0.amt("de-pension")).toBe(6045);
    expect(r.amt("de-pension")).toBe(6649.5);
    expect(r.amt("de-unemployment")).toBe(929.5);
  });
});
