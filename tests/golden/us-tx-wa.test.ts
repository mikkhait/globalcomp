/**
 * Texas: no state income tax; employer UI entry-level 2.70% on $9,000 (2026) —
 *   https://www.twc.texas.gov/programs/unemployment-tax/tax-rates
 * Washington: no wage income tax (9.9% on income > $1M starts 2028, out of scope).
 *   PFML 1.13% to $184,500; employee 71.43%, employer (50+ employees) 28.57% — https://paidleave.wa.gov/estimate-your-paid-leave-payments/
 *   WA Cares 0.58%, no cap — https://wacaresfund.wa.gov/employers
 *   L&I class 4904 per hour (2026 composite 0.2223, employee 0.1007; 2027 0.2309 / 0.10425) × 2,080 h —
 *   https://www.lni.wa.gov/insurance/_docs/2026RatesBusTypeClassCode.xlsx, …/2027RatesByClassCodeFund.xlsx
 */
import { describe, expect, it } from "vitest";
import { toMinor } from "../../src/engine/money";
import { netMinor, run, withBonus } from "./helpers";

describe("us-tx", () => {
  it("$150,000: employer UI only, no state income tax", () => {
    const r = run(["us-federal", "us-tx"], 150000, "2026-06-01");
    expect(r.amt("tx-ui")).toBe(243);
    expect(r.lines.incomeTax.map((l) => l.id)).toEqual(["us-income-tax"]);
  });
  it("2027 uses 2026 TX UI, flagged stale", () => {
    expect(run(["us-federal", "us-tx"], 150000, "2027-02-01").stale.map((s) => s.component)).toEqual(["us-tx"]);
  });
});

describe("us-wa 2026", () => {
  const WA = ["us-federal", "us-wa"];
  it("$150,000: PFML, WA Cares, L&I; WA UI not modelled", () => {
    const r = run(WA, 150000, "2026-06-01");
    expect(r.amt("wa-pfml")).toBeCloseTo(150000 * 0.0113 * 0.7143, 2); // 1,210.74
    expect(r.amt("wa-cares")).toBe(870);
    expect(r.amt("wa-lni")).toBeCloseTo(0.1007 * 2080, 2); // 209.46
    expect(r.amt("wa-pfml-employer")).toBeCloseTo(150000 * 0.0113 * 0.2857, 2); // 484.26
    expect(r.amt("wa-lni-employer")).toBeCloseTo((0.2223 - 0.1007) * 2080, 2); // 252.93
    expect(r.lines.notModelled.map((n) => n.id)).toContain("wa-ui");
    expect(r.lines.incomeTax.map((l) => l.id)).toEqual(["us-income-tax"]);
  });
  it("PFML stops at the Social Security cap; WA Cares does not", () => {
    const r = run(WA, 200000, "2026-06-01");
    expect(r.amt("wa-pfml")).toBeCloseTo(184500 * 0.0113 * 0.7143, 2);
    expect(r.amt("wa-cares")).toBe(1160);
  });
  it("small employers (< 50) pay no PFML employer share", () => {
    expect(run(WA, 150000, "2026-06-01", "small").has("wa-pfml-employer")).toBe(false);
  });
  it("2027: new L&I rates", () => {
    const r = run(WA, 150000, "2027-03-01");
    expect(r.amt("wa-lni")).toBeCloseTo(0.10425 * 2080, 2); // 216.84
    expect(r.amt("wa-lni-employer")).toBeCloseTo((0.2309 - 0.10425) * 2080, 2); // 263.43
  });
});

/**
 * Bonus (design spec section 5): plain engineer L4 at P50, base $180,250, 10 % bonus $18,025, annual gross $198,275.
 * Hand-worked by an independent Decimal calculation from the tables cited above (no engine code), to the cent.
 *  Federal: taxable 182,175 → 36,320; at base 31,994, so the bonus adds 24 % × 18,025 = 4,326 (the ordinary marginal rate,
 *    not the 22 % flat supplemental withholding rate, which only changes withholding timing).
 *  Social Security: 6.2 % × 184,500 = 11,439 (base 11,175.50, so +263.50, not 6.2 % × 18,025); Medicare 1.45 % × 198,275 =
 *    2,874.99, no Additional Medicare below $200,000.
 *  Texas and Washington levy no state tax on wages, so the bonus adds no state income-tax line.
 *  TX: employer UI 2.70 % × the $9,000 wage base = 243, unchanged by the bonus.
 *  WA: PFML 1.13 % to the 184,500 cap, employee share 71.43 %: 1.13 % × 184,500 × 0.7143 = 1,489.21 (base 1,454.90, so the
 *    bonus pushes it into the cap), employer 28.57 % = 595.64; WA Cares 0.58 % × 198,275 = 1,149.995 → 1,150.00 (no cap;
 *    base 1,045.45); L&I is per hour and does not move.
 */
describe("us-tx — 10 % bonus on an L4 P50 base of $180,250", () => {
  const D = "2026-06-01";
  const TX = ["us-federal", "us-tx"];

  it("the bonus is added to annual gross; the only income tax is federal, at the ordinary marginal rate", () => {
    const b = withBonus("us-tx", 180250, 10, D);
    expect(b.gross).toBe(toMinor(198275));
    expect(b.employee.net).toBe(netMinor(198275, [36320, 11439, 2874.99]));
    const r = run(TX, 198275, D);
    expect(r.lines.incomeTax.map((l) => l.id)).toEqual(["us-income-tax"]);
    expect(r.amt("us-income-tax")).toBe(36320);
    expect(r.amt("us-income-tax") - run(TX, 180250, D).amt("us-income-tax")).toBeCloseTo(0.24 * 18025, 2); // 4,326
  });

  it("the bonus pushes Social Security into its wage base; TX UI is on a $9,000 base and does not move", () => {
    const r = run(TX, 198275, D);
    expect(r.amt("us-social-security")).toBe(11439);
    expect(r.amt("us-social-security") - run(TX, 180250, D).amt("us-social-security")).toBe(263.5);
    expect(r.amt("us-medicare")).toBe(2874.99);
    expect(r.has("us-additional-medicare")).toBe(false);
    expect(r.amt("tx-ui")).toBe(243);
  });
});

describe("us-wa 2026 — 10 % bonus on an L4 P50 base of $180,250", () => {
  const D = "2026-06-01";
  const WA = ["us-federal", "us-wa"];

  it("the bonus is added to annual gross and the take-home is gross minus the hand-worked chain", () => {
    const b = withBonus("us-wa", 180250, 10, D);
    expect(b.gross).toBe(toMinor(198275));
    expect(b.employee.net).toBe(netMinor(198275, [36320, 11439, 2874.99, 1489.21, 1150, 209.46]));
  });

  it("federal tax at the ordinary marginal rate; no WA wage income tax", () => {
    const r = run(WA, 198275, D);
    expect(r.lines.incomeTax.map((l) => l.id)).toEqual(["us-income-tax"]);
    expect(r.amt("us-income-tax")).toBe(36320);
    expect(r.amt("us-income-tax") - run(WA, 180250, D).amt("us-income-tax")).toBeCloseTo(0.24 * 18025, 2); // 4,326
  });

  it("the bonus pushes PFML and Social Security into their caps; WA Cares has none", () => {
    const r = run(WA, 198275, D);
    const r0 = run(WA, 180250, D);
    expect(r0.amt("wa-pfml")).toBeCloseTo(1454.9, 1); // 1.13 % × 180,250 × 0.7143 = 1,454.904, below the cap; the cent depends on rounding the premium before the split
    expect(r.amt("wa-pfml")).toBe(1489.21); // 1.13 % × 184,500 × 0.7143
    expect(r.amt("wa-pfml-employer")).toBe(595.64);
    expect(r.amt("us-social-security")).toBe(11439);
    expect(r0.amt("wa-cares")).toBe(1045.45);
    expect(r.amt("wa-cares")).toBe(1150); // 0.58 % × 198,275 = 1,149.995, half up
    expect(r.amt("wa-lni")).toBe(209.46);
    expect(r.amt("wa-lni-employer")).toBe(252.93);
  });
});
