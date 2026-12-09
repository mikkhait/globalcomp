/**
 * UK (England), 2026/27 tax year from 2026-04-06. Hand-computed from:
 *  PA £12,570, taper £1 per £2 over £100,000; 20% / 40% / 45% over £125,140 — https://www.gov.uk/income-tax-rates
 *  NI: employee 8% PT–UEL (12,570–50,270), 2% above; employer 15% over ST £5,000 —
 *    https://www.gov.uk/guidance/rates-and-thresholds-for-employers-2026-to-2027
 *  Apprenticeship levy 0.5% (established) — same page
 *  Auto-enrolment employer 3% of £6,240–£50,270 (trigger £10,000) — gov.uk AE earnings-band review 2026/27
 */
import { describe, expect, it } from "vitest";
import { ScenarioError } from "../../src/engine/types";
import { run } from "./helpers";

const UK = ["uk"];

describe("uk 2026/27", () => {
  it("£80,000: income tax, NI, pension, levy", () => {
    const r = run(UK, 80000, "2026-06-01");
    expect(r.amt("uk-income-tax")).toBeCloseTo(0.2 * 37700 + 0.4 * (67430 - 37700), 2); // 19,432
    expect(r.amt("uk-ni")).toBeCloseTo(0.08 * (50270 - 12570) + 0.02 * (80000 - 50270), 2); // 3,610.60
    expect(80000 - r.employeeTotal).toBeCloseTo(56957.4, 2);
    expect(r.amt("uk-ni-employer")).toBe(11250);
    expect(r.amt("uk-pension-employer")).toBeCloseTo(1320.9, 2);
    expect(r.amt("uk-apprenticeship-levy")).toBe(400);
    expect(r.lines.notModelled.map((n) => n.id)).toContain("uk-employment-allowance");
  });

  it("£110,000: personal allowance tapered to £7,570", () => {
    expect(run(UK, 110000, "2026-06-01").amt("uk-income-tax")).toBeCloseTo(7540 + 0.4 * (102430 - 37700), 2); // 33,432
  });

  it("£125,140: allowance gone, still no 45%", () => {
    expect(run(UK, 125140, "2026-06-01").amt("uk-income-tax")).toBeCloseTo(7540 + 0.4 * (125140 - 37700), 2); // 42,516
  });

  it("£150,000: additional rate above £125,140", () => {
    expect(run(UK, 150000, "2026-06-01").amt("uk-income-tax")).toBeCloseTo(7540 + 0.4 * 87440 + 0.45 * 24860, 2); // 53,703
  });

  it("caps: NI at the UEL and $1 above; pension at the qualifying upper limit", () => {
    expect(run(UK, 50270, "2026-06-01").amt("uk-ni")).toBeCloseTo(3016, 2);
    expect(run(UK, 50271, "2026-06-01").amt("uk-ni")).toBeCloseTo(3016.02, 2);
    expect(run(UK, 50271, "2026-06-01").amt("uk-pension-employer")).toBeCloseTo(1320.9, 2);
  });

  it("small employers pay no apprenticeship levy", () => {
    expect(run(UK, 80000, "2026-06-01", "small").has("uk-apprenticeship-levy")).toBe(false);
  });

  it("no rules before 2026-04-06 (no 2025/26 file)", () => {
    expect(() => run(UK, 80000, "2026-04-05")).toThrow(ScenarioError);
  });
});

describe("uk 2027/28", () => {
  it("switches on 2027-04-06 with frozen thresholds", () => {
    const r = run(UK, 80000, "2027-04-06");
    expect(r.rulesUsed[0]!.effectiveFrom).toBe("2027-04-06");
    expect(r.amt("uk-income-tax")).toBeCloseTo(19432, 2);
    expect(r.amt("uk-ni-employer")).toBe(11250);
  });
});

/**
 * HMRC "Estimate your take-home pay" 2026/27 (research/…/calculator-checks.md). HMRC uses tax code 1257L
 * (allowance £12,579), so its income tax is £3.60 lower wherever the 40% band applies with an allowance;
 * the engine uses the statutory £12,570. National Insurance must match exactly.
 */
describe("HMRC estimator cross-check 2026/27", () => {
  it("£80,000: tax 7,540 + 11,888.40 (1257L), NI 3,610.60", () => {
    const r = run(UK, 80000, "2026-06-01");
    expect(r.amt("uk-income-tax") - (7540 + 11888.4)).toBeCloseTo(3.6, 2);
    expect(r.amt("uk-ni")).toBe(3610.6);
  });
  it("£110,000: allowance 7,570; NI 4,210.60", () => {
    const r = run(UK, 110000, "2026-06-01");
    expect(r.amt("uk-income-tax") - (7540 + 25888.4)).toBeCloseTo(3.6, 2);
    expect(r.amt("uk-ni")).toBe(4210.6);
  });
  it("£150,000: exact — tax 53,703, NI 5,010.60", () => {
    const r = run(UK, 150000, "2026-06-01");
    expect(r.amt("uk-income-tax")).toBe(7540 + 34976 + 11187);
    expect(r.amt("uk-ni")).toBe(5010.6);
  });
});
