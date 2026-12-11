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
import { toMinor } from "../../src/engine/money";
import { netMinor, run, withBonus } from "./helpers";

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

/**
 * Bonus (design spec section 5), Slovakia. Hand-worked from the statute written as arithmetic (see the header), by an
 * independent Decimal calculation (no engine code), to the cent. The bonus is part of annual pay: it is in the base of every
 * contribution (funds up to the 16,764 × 12 = 201,168 ceiling, health uncapped), it is net of the insurance the employee pays
 * in the tax base, and it is taxed on the ordinary 19 / 25 / 30 / 35 % scale. The model spreads pay evenly over 12 months, so the
 * monthly ceiling applies as 12 times; a bonus paid in a single month (which would hit the monthly ceiling) is not modelled.
 *
 * Plain engineer L4 at P50: base EUR 59,225 + 10 % bonus 5,922.50 = EUR 65,147.50, below the ceiling. Employee: sickness
 *  912.06, old-age 2,605.90, disability 1,954.42, unemployment 651.47, health 3,257.37 (each rounded down), total 9,381.22. Tax base
 *  65,147.50 − 9,381.22 = 55,766.28; the non-taxable part is gone (51.6 × 284.13 − 55,766.28 / 3 < 0); tax 19 % × 43,983.32 +
 *  25 % × (55,766.28 − 43,983.32) = 11,302.57. At base the tax base is 50,696.60 and tax 10,035.15; both sit in the 25 % band, so the
 *  bonus adds 25 % × (55,766.28 − 50,696.60) = 1,267.42, net of the 14.4 % insurance on the bonus.
 *
 * Bonus across the 201,168 ceiling: base EUR 190,000 + 10 % = EUR 209,000. The funds stop at the ceiling: sickness 1.4 % ×
 *  201,168 = 2,816.35 (base 2,660), old-age 8,046.72 (7,600), disability 6,035.04 (5,700), unemployment 2,011.68 (1,900); health
 *  5 % × 209,000 = 10,450 (base 9,500) does not. Tax base 209,000 − 29,359.79 = 179,640.21 in the 35 % band (above 75,010.32): tax
 *  8,356.83 + 4,091.47 + 4,398.33 + 35 % × 104,629.89 = 53,467.10 (base 47,517.02 on 162,640), so the bonus adds 35 % × 17,000.21 = 5,950.07
 *  (the bonus less the 1,999.79 of extra insurance, which is less than 14.4 % × bonus because the funds are capped).
 *  Employer: funds at the ceiling 28,163.52 old-age, 2,816.35 sickness, 6,035.04 disability, 2,011.68 unemployment, 502.92 guarantee,
 *  9,555.48 reserve; accident 0.8 % × 209,000 = 1,672 and health 11 % = 22,990 do not stop.
 */
describe("sk 2026 — 10 % bonus on an L4 P50 base of EUR 59,225", () => {
  const D = "2026-06-01";

  it("the bonus is added to annual gross and the take-home is gross minus the hand-worked chain", () => {
    const b = withBonus("sk", 59225, 10, D);
    expect(b.gross).toBe(toMinor(65147.5));
    expect(b.employee.net).toBe(netMinor(65147.5, [11302.57, 912.06, 2605.9, 1954.42, 651.47, 3257.37]));
  });

  it("income tax takes the bonus on the ordinary 25 % band, net of the insurance it adds", () => {
    const r = run(SK, 65147.5, D);
    const r0 = run(SK, 59225, D);
    expect(r0.amt("sk-income-tax")).toBe(10035.15);
    expect(r.amt("sk-income-tax")).toBe(11302.57);
    expect(r.amt("sk-income-tax") - r0.amt("sk-income-tax")).toBeCloseTo(0.25 * (55766.28 - 50696.6), 2); // 1,267.42
  });

  it("every contribution is charged on the whole bonus below the ceiling", () => {
    const r = run(SK, 65147.5, D);
    expect(r.amt("sk-sickness")).toBe(912.06);
    expect(r.amt("sk-old-age")).toBe(2605.9);
    expect(r.amt("sk-disability")).toBe(1954.42);
    expect(r.amt("sk-unemployment")).toBe(651.47);
    expect(r.amt("sk-health")).toBe(3257.37);
    expect(r.amt("sk-sickness-employer")).toBe(912.06);
    expect(r.amt("sk-old-age-employer")).toBe(9120.65);
    expect(r.amt("sk-disability-employer")).toBe(1954.42);
    expect(r.amt("sk-unemployment-employer")).toBe(651.47);
    expect(r.amt("sk-guarantee-employer")).toBe(162.86);
    expect(r.amt("sk-reserve-fund")).toBe(3094.5);
    expect(r.amt("sk-accident-employer")).toBe(521.18);
    expect(r.amt("sk-health-employer")).toBe(7166.22);
  });
});

describe("sk 2026 — 10 % bonus that crosses the 201,168 ceiling", () => {
  const D = "2026-06-01";

  it("EUR 190,000 + 10 % = 209,000: the funds stop at the ceiling; health, accident and the tax scale do not", () => {
    const b = withBonus("sk", 190000, 10, D);
    expect(b.gross).toBe(toMinor(209000));
    expect(b.employee.net).toBe(netMinor(209000, [53467.1, 2816.35, 8046.72, 6035.04, 2011.68, 10450]));
    const r = run(SK, 209000, D);
    const r0 = run(SK, 190000, D);
    expect(r0.amt("sk-income-tax")).toBe(47517.02);
    expect(r.amt("sk-income-tax")).toBe(53467.1);
    expect(r.amt("sk-income-tax") - r0.amt("sk-income-tax")).toBeCloseTo(0.35 * 17000.21, 1); // 5,950.07
    expect(r0.amt("sk-sickness")).toBe(2660);
    expect(r.amt("sk-sickness")).toBe(2816.35);
    expect(r0.amt("sk-old-age")).toBe(7600);
    expect(r.amt("sk-old-age")).toBe(8046.72);
    expect(r0.amt("sk-disability")).toBe(5700);
    expect(r.amt("sk-disability")).toBe(6035.04);
    expect(r0.amt("sk-unemployment")).toBe(1900);
    expect(r.amt("sk-unemployment")).toBe(2011.68);
    expect(r0.amt("sk-health")).toBe(9500);
    expect(r.amt("sk-health")).toBe(10450);
    expect(r.amt("sk-old-age-employer")).toBe(28163.52);
    expect(r.amt("sk-reserve-fund")).toBe(9555.48);
    expect(r.amt("sk-accident-employer")).toBe(1672);
    expect(r.amt("sk-health-employer")).toBe(22990);
  });
});
