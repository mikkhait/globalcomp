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
import { toMinor } from "../../src/engine/money";
import { netMinor, run, withBonus } from "./helpers";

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

/**
 * Bonus (design spec section 5). Hand-worked by an independent Decimal calculation from the published 2026/27 rates cited
 * above (no engine code), to the penny. The bonus is ordinary earnings: it is taxed at the income-tax rates in force, it counts
 * towards the National Insurance upper earnings limit (UEL) and the personal-allowance taper, and it is not subject to any
 * separate bonus rate (HMRC taxes bonuses through PAYE as ordinary pay).
 *
 * Plain engineer L4 at P50: base £63,860 + 10 % bonus £6,386 = £70,246. Taxable 70,246 − 12,570 = 57,676: 20 % × 37,700 +
 *  40 % × 19,976 = 15,530.40; at base (taxable 51,290) 12,976, so the bonus adds 40 % × 6,386 = 2,554.40. NI 8 % × 37,700 +
 *  2 % × (70,246 − 50,270) = 3,415.52; at base 3,287.80, so the bonus adds 2 % × 6,386 = 127.72 (above the UEL, not 8 %).
 *  Employer NI 15 % × (70,246 − 5,000) = 9,786.90; the pension band is already full at base (3 % × 44,030 = 1,320.90);
 *  apprenticeship levy 0.5 % × 70,246 = 351.23.
 *
 * Bonus across the UEL: base £47,000 + 10 % = £51,700. Taxable 39,130: 20 % × 37,700 + 40 % × 1,430 = 8,112 (base 6,886).
 *  NI 8 % × 37,700 + 2 % × 1,430 = 3,044.60 (base 2,754.40): the bonus adds 8 % × 3,270 + 2 % × 1,430 = 290.20. The employer
 *  pension contribution reaches its upper limit: 3 % × 44,030 = 1,320.90 (base 3 % × 40,760 = 1,222.80).
 *
 * Bonus across the £100,000 personal-allowance taper: base £95,000 + 10 % = £104,500. Allowance 12,570 − 4,500 / 2 = 10,320;
 *  taxable 94,180: 20 % × 37,700 + 40 % × 56,480 = 30,132; at base (allowance 12,570, taxable 82,430) 25,432. The bonus adds
 *  4,700 = 40 % × 9,500 + 40 % × 2,250 (the allowance lost): an effective 49.5 % on the whole bonus. NI 8 % × 37,700 + 2 % × 54,230 = 4,100.60.
 */
describe("uk 2026/27 — 10 % bonus on an L4 P50 base of £63,860", () => {
  const D = "2026-06-01";

  it("the bonus is added to annual gross and the take-home is gross minus the hand-worked chain", () => {
    const b = withBonus("uk", 63860, 10, D);
    expect(b.gross).toBe(toMinor(70246));
    expect(b.employee.net).toBe(netMinor(70246, [15530.4, 3415.52]));
  });

  it("income tax at 40 % and NI at the 2 % above-UEL rate on the whole bonus", () => {
    const r = run(UK, 70246, D);
    const r0 = run(UK, 63860, D);
    expect(r.amt("uk-income-tax")).toBe(15530.4);
    expect(r.amt("uk-income-tax") - r0.amt("uk-income-tax")).toBeCloseTo(0.4 * 6386, 2); // 2,554.40
    expect(r.amt("uk-ni")).toBe(3415.52);
    expect(r.amt("uk-ni") - r0.amt("uk-ni")).toBeCloseTo(0.02 * 6386, 2); // 127.72
  });

  it("employer NI grows with the bonus; the pension band is already full; the levy is 0.5 % of pay", () => {
    const r = run(UK, 70246, D);
    expect(r.amt("uk-ni-employer")).toBe(9786.9);
    expect(r.amt("uk-pension-employer")).toBe(1320.9);
    expect(run(UK, 63860, D).amt("uk-pension-employer")).toBe(1320.9);
    expect(r.amt("uk-apprenticeship-levy")).toBe(351.23);
  });
});

describe("uk 2026/27 — 10 % bonus that crosses the NI upper earnings limit", () => {
  const D = "2026-06-01";

  it("£47,000 + 10 % = £51,700: 8 % NI up to £50,270, 2 % above; the employer pension reaches its upper limit", () => {
    const b = withBonus("uk", 47000, 10, D);
    expect(b.gross).toBe(toMinor(51700));
    expect(b.employee.net).toBe(netMinor(51700, [8112, 3044.6]));
    const r = run(UK, 51700, D);
    const r0 = run(UK, 47000, D);
    expect(r0.amt("uk-income-tax")).toBe(6886);
    expect(r.amt("uk-income-tax")).toBe(8112);
    expect(r0.amt("uk-ni")).toBe(2754.4);
    expect(r.amt("uk-ni")).toBe(3044.6);
    expect(r.amt("uk-ni") - r0.amt("uk-ni")).toBeCloseTo(0.08 * 3270 + 0.02 * 1430, 2); // 290.20
    expect(r0.amt("uk-pension-employer")).toBe(1222.8);
    expect(r.amt("uk-pension-employer")).toBe(1320.9);
  });
});

describe("uk 2026/27 — 10 % bonus that crosses the £100,000 personal-allowance taper", () => {
  const D = "2026-06-01";

  it("£95,000 + 10 % = £104,500: the bonus also costs £2,250 of allowance, taxed at 40 %", () => {
    const b = withBonus("uk", 95000, 10, D);
    expect(b.gross).toBe(toMinor(104500));
    expect(b.employee.net).toBe(netMinor(104500, [30132, 4100.6]));
    const r = run(UK, 104500, D);
    const r0 = run(UK, 95000, D);
    expect(r0.amt("uk-income-tax")).toBe(25432);
    expect(r.amt("uk-income-tax")).toBe(30132);
    expect(r.amt("uk-income-tax") - r0.amt("uk-income-tax")).toBe(0.4 * 9500 + 0.4 * 2250); // 4,700
    expect(r.amt("uk-ni")).toBe(4100.6);
  });
});
