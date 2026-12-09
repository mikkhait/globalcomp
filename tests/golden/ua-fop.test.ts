/**
 * Ukraine, FOP group 3 (single-tax payer, not a VAT payer), 2026: 5% single tax on revenue, military levy 1% of
 * revenue, ESV "for yourself" at the minimum (22% × minimum wage 8,647 UAH = 1,902.34 UAH/month).
 *
 * Source: State Tax Service of Ukraine (Kyiv region office), "Для ФОП єдиного податку 3 групи", 24 Dec 2025 —
 * 5% (3% for VAT payers), ESV 1,902.34 UAH/month, military levy 1% of actual income, annual revenue limit
 * 10,091,049 UAH (1,167 minimum wages). https://kyivobl.tax.gov.ua/media-ark/news-ark/965745.html
 * Minimum wage 8,647 UAH from 1 Jan 2026 (State Budget Law 2026, art. 8): 8,647 × 22% = 1,902.34.
 *
 * Expected values are hand-worked from those published rates by an independent script (Decimal arithmetic, no
 * engine code). The tax service publishes no annual calculator; these are the figures the engine must reproduce.
 */
import { describe, expect, it } from "vitest";
import { ScenarioError } from "../../src/engine/types";
import { run } from "./helpers";

const FOP = ["ua-fop"];
const D = "2026-06-01";

describe("ua fop group 3 2026", () => {
  it("UAH 1,200,000: 5% single tax, 1% military levy, ESV 12 × 1,902.34", () => {
    const r = run(FOP, 1200000, D);
    expect(r.amt("ua-fop-single-tax")).toBe(60000);
    expect(r.amt("ua-fop-military-levy")).toBe(12000);
    expect(r.amt("ua-fop-esv")).toBe(22828.08);
    expect(1200000 - r.employeeTotal).toBeCloseTo(1105171.92, 2);
    expect(r.employerTotal).toBe(0);
  });

  it("UAH 2,400,000", () => {
    const r = run(FOP, 2400000, D);
    expect(r.amt("ua-fop-single-tax")).toBe(120000);
    expect(r.amt("ua-fop-military-levy")).toBe(24000);
    expect(2400000 - r.employeeTotal).toBeCloseTo(2233171.92, 2);
  });

  it("UAH 4,000,000: ESV stays flat while single tax scales", () => {
    const r = run(FOP, 4000000, D);
    expect(r.amt("ua-fop-single-tax")).toBe(200000);
    expect(r.amt("ua-fop-esv")).toBe(22828.08);
    expect(4000000 - r.employeeTotal).toBeCloseTo(3737171.92, 2);
  });

  it("at the group-3 revenue limit exactly (10,091,049 UAH) the regime still applies", () => {
    const r = run(FOP, 10091049, D);
    expect(r.amt("ua-fop-single-tax")).toBe(504552.45);
    expect(r.amt("ua-fop-military-levy")).toBe(100910.49);
    expect(10091049 - r.employeeTotal).toBeCloseTo(9462757.98, 2);
  });

  it("above the limit group 3 is not available: refuses rather than printing a wrong number", () => {
    expect(() => run(FOP, 10091050, D)).toThrow(expect.objectContaining({ code: "MODEL_NOT_APPLICABLE" }));
  });

  it("states what it does not model, so the UI can show the assumptions", () => {
    const ids = run(FOP, 1200000, D).lines.notModelled.map((n) => n.id);
    expect(ids).toEqual(expect.arrayContaining(["ua-fop-business-expenses", "ua-fop-vat", "ua-fop-esv-base"]));
  });

  it("has no rules before 2026-01-01", () => {
    expect(() => run(FOP, 1200000, "2025-12-31")).toThrow(ScenarioError);
  });

  it("marks 2026 rules stale from 2027-01-01 (2027 minimum wage is not in sourced data yet)", () => {
    expect(run(FOP, 1200000, D).stale).toEqual([]);
    expect(run(FOP, 1200000, "2027-01-01").stale).toEqual([{ component: "ua-fop", effectiveFrom: "2026-01-01", expectedNextFrom: "2027-01-01" }]);
  });
});
