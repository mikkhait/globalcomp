/**
 * Poland, B2B (JDG), 2026: flat 19% income tax ("liniowy"), standard ZUS, health contribution 4.9%.
 * Annual figures for a sole trader invoicing PLN `R` for the whole year with zero deductible costs.
 *
 * Sources for the inputs (all primary):
 *  - ZUS, "Wysokość składek za osoby prowadzące działalność gospodarczą", contributions Jan–Dec 2026, full
 *    (non-preferential) base 5,652 zł: pension 1,103.27 · disability 452.16 · accident 94.39 · Labour Fund+FS 138.47
 *    = 1,788.29 zł/month without voluntary sickness insurance (same page: "1788,29 zł")
 *    https://www.zus.pl/baza-wiedzy/skladki-wskazniki-odsetki/skladki/wysokosc-skladek-na-ubezpieczenia-spoleczne
 *  - Health: 4.9% of income on liniowy, monthly base never below the minimum wage 4,806 zł → 432.54 zł/month
 *    (same ZUS page, section 5).
 *  - Health deduction limit 2026: 14,100 zł — Obwieszczenie MFiG 12.12.2025, M.P. 2025 poz. 1274
 *    https://monitorpolski.gov.pl/M2025000127401.pdf
 *  - Tax: 19% of (income − ZUS social − deductible health), base and tax each rounded to whole zł.
 *
 * Expected values below are hand-worked from those published rates by an independent script (Decimal
 * arithmetic, no engine code), NOT read off an official calculator: no official calculator offers an
 * annual B2B breakdown to the grosz. They are the figures the engine must reproduce exactly.
 */
import { describe, expect, it } from "vitest";
import { ScenarioError } from "../../src/engine/types";
import { run } from "./helpers";

const B2B = ["pl-b2b"];
const D = "2026-06-01";

describe("pl b2b 2026", () => {
  it("ZUS social: 12 × the official monthly table, voluntary sickness excluded", () => {
    const r = run(B2B, 216300, D);
    expect(r.amt("pl-b2b-zus-pension") / 12).toBeCloseTo(1103.27, 2);
    expect(r.amt("pl-b2b-zus-disability") / 12).toBeCloseTo(452.16, 2);
    expect(r.amt("pl-b2b-zus-accident") / 12).toBeCloseTo(94.39, 2);
    expect(r.amt("pl-b2b-zus-labour-fund") / 12).toBeCloseTo(138.47, 2);
    expect(r.has("pl-b2b-zus-sickness")).toBe(false);
    expect(r.amt("pl-b2b-zus-pension") + r.amt("pl-b2b-zus-disability") + r.amt("pl-b2b-zus-accident") + r.amt("pl-b2b-zus-labour-fund")).toBe(21459.48);
  });

  it("PLN 216,300 (L4 P50-ish): health 4.9% of income, fully deductible", () => {
    const r = run(B2B, 216300, D);
    expect(r.amt("pl-b2b-health")).toBe(9547.19); // 4.9% × (216,300 − 21,459.48)
    expect(r.amt("pl-b2b-income-tax")).toBe(35206); // 19% × 185,293
    expect(216300 - r.employeeTotal).toBeCloseTo(150087.33, 2);
    expect(r.employerTotal).toBe(0);
  });

  it("PLN 100,000 (low income): the minimum health contribution applies", () => {
    const r = run(B2B, 100000, D);
    expect(r.amt("pl-b2b-health")).toBe(5190.48); // 12 × 432.54, above 4.9% × 78,540.52 = 3,848.48
    expect(r.amt("pl-b2b-income-tax")).toBe(13937); // 19% × 73,350
    expect(100000 - r.employeeTotal).toBeCloseTo(59413.04, 2);
  });

  it("PLN 401,700 (L6 P75-ish): the health deduction stops at 14,100, the contribution does not", () => {
    const r = run(B2B, 401700, D);
    expect(r.amt("pl-b2b-health")).toBe(18631.79); // 4.9% × 380,240.52, paid in full
    expect(r.amt("pl-b2b-income-tax")).toBe(69567); // 19% × 366,141 (only 14,100 deducted)
    expect(401700 - r.employeeTotal).toBeCloseTo(292041.73, 2);
  });

  it("the deduction limit bites at income where 4.9% passes 14,100 (R = 309,215: contribution 14,100.02)", () => {
    const r = run(B2B, 309215, D);
    expect(r.amt("pl-b2b-health")).toBe(14100.02);
    expect(r.amt("pl-b2b-income-tax")).toBe(51995); // 19% × 273,656 — deduction is 14,100.00, not 14,100.02
  });

  it("PLN 150,008: the tax base is rounded to whole zł before 19% (Ordynacja art. 63: 50 grosze and up round up)", () => {
    const r = run(B2B, 150008, D);
    expect(r.amt("pl-b2b-health")).toBe(6298.88);
    expect(r.taxable).toBe(122250); // 122,249.64 rounded
    expect(r.amt("pl-b2b-income-tax")).toBe(23228); // 19% × 122,250 = 23,227.50, rounds up; unrounded base would give 23,227
    expect(150008 - r.employeeTotal).toBeCloseTo(99021.64, 2);
  });

  it("PLN 237,930 (216,300 + 10% bonus): bonus is ordinary invoiced income", () => {
    const r = run(B2B, 237930, D);
    expect(r.amt("pl-b2b-health")).toBe(10607.06);
    expect(r.amt("pl-b2b-income-tax")).toBe(39114);
    expect(237930 - r.employeeTotal).toBeCloseTo(166749.46, 2);
  });

  it("states what it does not model, so the UI can show the assumptions", () => {
    const ids = run(B2B, 216300, D).lines.notModelled.map((n) => n.id);
    expect(ids).toEqual(expect.arrayContaining(["pl-b2b-business-expenses", "pl-b2b-preferential-zus", "pl-b2b-sickness", "pl-b2b-vat"]));
  });

  it("has no rules before 2026-01-01", () => {
    expect(() => run(B2B, 216300, "2025-12-31")).toThrow(ScenarioError);
  });

  it("marks 2026 rules stale from 2027-01-01 (2027 ZUS/health/limit figures are not published as sourced data yet)", () => {
    expect(run(B2B, 216300, D).stale).toEqual([]);
    expect(run(B2B, 216300, "2027-01-01").stale).toEqual([{ component: "pl-b2b", effectiveFrom: "2026-01-01", expectedNextFrom: "2027-01-01" }]);
  });
});
