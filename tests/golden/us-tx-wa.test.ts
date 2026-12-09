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
import { run } from "./helpers";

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
