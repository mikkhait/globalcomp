/**
 * Lithuania 2026, employee on an indefinite contract, single, no children, no pillar II enrolment, accident group I,
 * resident. Annual liability.
 *
 * Income tax (GPM): VMI "Metine GPM skaiciuokle" 2026 — https://www.vmi.lt/TPP/GPMSkaiciuokle/ — Darbo pajamos, run 2026-12-08:
 *   10,000 -> 207.20; 14,000 -> 1,023.27; 20,000 -> 2,811.27; 25,000 -> 4,301.27; 30,000 -> 5,791.27; 32,129 -> 6,425.71;
 *   32,130 -> 6,426.00; 40,000 -> 8,000.00; 60,000 -> 12,000.00; 83,237 -> 16,647.40; 90,000 -> 18,338.13;
 *   100,000 -> 20,838.13; 138,729 -> 30,520.38; 150,000 -> 34,127.10; 200,000 -> 50,127.10.
 *   (20 % to 36 VDU = 83,237.40, 25 % to 60 VDU = 138,729, 32 % above, VDU 2026 = 2,312.15; minus 20 % of the annual
 *   non-taxable amount MNPD = 8,964 − 0.49 × (income − 13,836), zero from 32,129.88: GPMI art. 6 and 20.)
 * Social: employee VSD 12.52 % to the 60-VDU ceiling 138,729 and PSD 6.98 % uncapped; employer unemployment 1.31 % and
 *   accident 0.14 % to the ceiling, Guarantee Fund 0.16 % and Long-term employment benefit fund 0.16 % uncapped
 *   (Sodra https://sodra.lt/imoku-tarifai/imoku-tarifai-taikomi-uz-samdomus-darbuotojus, ceiling: Sodra 2026 notice).
 * 2027 is a draft: VDU 2,522.15 (not yet adopted by the Seimas) and MMA 1,245 (official) — see data/tax/components/lt/2027-01-01.yaml.
 */
import { describe, expect, it } from "vitest";
import { ScenarioError } from "../../src/engine/types";
import { run } from "./helpers";

const LT = ["lt"];

describe("lt 2026 — GPM against the VMI annual calculator", () => {
  const cases: [number, number][] = [
    [10000, 207.2],
    [14000, 1023.27],
    [20000, 2811.27],
    [25000, 4301.27],
    [30000, 5791.27],
    [32129, 6425.71],
    [32130, 6426],
    [40000, 8000],
    [60000, 12000],
    [83237, 16647.4],
    [90000, 18338.13],
    [100000, 20838.13],
    [138729, 30520.38],
    [150000, 34127.1],
    [200000, 50127.1],
  ];
  for (const [gross, gpm] of cases) {
    it(`€${gross.toLocaleString("en")}: GPM ${gpm}`, () => {
      expect(run(LT, gross, "2026-06-01").amt("lt-income-tax")).toBe(gpm);
    });
  }
});

describe("lt 2026 — social contributions", () => {
  it("€60,000: VSD 12.52 %, PSD 6.98 %, employer 1.77 %", () => {
    const r = run(LT, 60000, "2026-06-01");
    expect(r.amt("lt-vsd")).toBe(7512);
    expect(r.amt("lt-psd")).toBe(4188);
    expect(r.amt("lt-unemployment-employer")).toBe(786); // 1.31 %
    expect(r.amt("lt-accident-employer")).toBe(84); // 0.14 %
    expect(r.amt("lt-guarantee-fund")).toBe(96); // 0.16 %
    expect(r.amt("lt-ltdf")).toBe(96); // 0.16 %
    expect(r.employerTotal).toBe(1062); // 1.77 %
    expect(60000 - r.employeeTotal).toBe(60000 - 12000 - 7512 - 4188);
  });

  it("€150,000: VSD and the employer's unemployment/accident stop at 138,729; PSD and the funds do not", () => {
    const r = run(LT, 150000, "2026-06-01");
    expect(r.amt("lt-vsd")).toBe(17368.87); // 12.52 % × 138,729
    expect(r.amt("lt-psd")).toBe(10470); // 6.98 % × 150,000
    expect(r.amt("lt-unemployment-employer")).toBe(1817.35); // 1.31 % × 138,729
    expect(r.amt("lt-accident-employer")).toBe(194.22); // 0.14 % × 138,729
    expect(r.amt("lt-guarantee-fund")).toBe(240);
    expect(r.amt("lt-ltdf")).toBe(240);
  });

  it("ceiling edge: VSD is equal at 138,729 and 138,730", () => {
    expect(run(LT, 138730, "2026-06-01").amt("lt-vsd")).toBe(run(LT, 138729, "2026-06-01").amt("lt-vsd"));
    expect(run(LT, 138730, "2026-06-01").amt("lt-psd")).toBeGreaterThan(run(LT, 138729, "2026-06-01").amt("lt-psd"));
  });

  it("no rules before 2026", () => {
    expect(() => run(LT, 60000, "2025-12-31")).toThrow(ScenarioError);
  });
});

describe("lt 2027 (draft VDU, unverified)", () => {
  it("switches on 2027-01-01: bands move to 90,797.40 / 151,329 and the MNPD to MMA 1,245", () => {
    const r = run(LT, 100000, "2027-01-01");
    expect(r.rulesUsed[0]!.effectiveFrom).toBe("2027-01-01");
    // 20 % × 90,797.40 + 25 % × (100,000 − 90,797.40); MNPD is zero at this income
    expect(r.amt("lt-income-tax")).toBe(20460.13);
    // MNPD 2027 = 8,964 − 0.49 × (20,000 − 14,940) = 6,484.6; 20 % × 20,000 − 20 % × 6,484.6 = 2,703.08
    expect(run(LT, 20000, "2027-01-01").amt("lt-income-tax")).toBe(2703.08);
    expect(run(LT, 200000, "2027-01-01").amt("lt-vsd")).toBe(18946.39); // 12.52 % × 151,329 (60 × 2,522.15)
  });
  it("is flagged stale once 2028 is due", () => {
    expect(run(LT, 60000, "2028-01-01").stale.map((s) => s.component)).toEqual(["lt"]);
  });
});
