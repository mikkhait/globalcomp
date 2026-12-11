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
import { toMinor } from "../../src/engine/money";
import { netMinor, run, withBonus } from "./helpers";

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

/**
 * Bonus (design spec section 5). Hand-worked by an independent Decimal calculation from the rates and VDU-based ceilings
 * cited above (no engine code), to the cent. The bonus is ordinary employment income (darbo pajamos): it is in the GPM base,
 * in the VSD/PSD base and counts against the 60-VDU VSD ceiling.
 *
 * Plain engineer L4 at P50: base EUR 62,315 + 10 % bonus 6,231.50 = EUR 68,546.50. Below 83,237.40 (36 VDU) GPM is a flat
 *  20 % and the non-taxable amount is zero above 32,129.88, so GPM = 20 % × 68,546.50 = 13,709.30 (base 12,463): the bonus adds
 *  20 % × 6,231.50 = 1,246.30. VSD 12.52 % × 68,546.50 = 8,582.02 and PSD 6.98 % = 4,784.55 (both uncapped here, base 7,801.84 and
 *  4,349.59); employer unemployment 1.31 % = 897.96, accident 0.14 % = 95.97, Guarantee Fund 0.16 % = 109.67, LTDF 0.16 % = 109.67.
 *
 * Bonus across the 138,729 ceiling: base EUR 130,000 + 10 % = EUR 143,000, which also crosses the 25 % / 32 % GPM edge at the same
 *  figure (60 VDU). GPM = 20 % × 83,237.40 + 25 % × 55,491.60 + 32 % × 4,271 = 31,887.10 (base 16,647.48 + 25 % × 46,762.60 =
 *  28,338.13): the bonus adds 25 % × 8,729 + 32 % × 4,271 = 3,548.97. VSD stops at 12.52 % × 138,729 = 17,368.87 (base
 *  12.52 % × 130,000 = 16,276), PSD does not: 6.98 % × 143,000 = 9,981.40 (base 9,074). Employer unemployment 1.31 % and accident 0.14 %
 *  stop at the ceiling: 1,817.35 and 194.22 (base 1,703 and 182); the funds do not: 228.80 each (base 208).
 */
describe("lt 2026 — 10 % bonus on an L4 P50 base of EUR 62,315", () => {
  const D = "2026-06-01";

  it("the bonus is added to annual gross and the take-home is gross minus the hand-worked chain", () => {
    const b = withBonus("lt", 62315, 10, D);
    expect(b.gross).toBe(toMinor(68546.5));
    expect(b.employee.net).toBe(netMinor(68546.5, [13709.3, 8582.02, 4784.55]));
  });

  it("GPM takes the bonus at the ordinary 20 % rate; VSD and PSD take it as ordinary pay", () => {
    const r = run(LT, 68546.5, D);
    const r0 = run(LT, 62315, D);
    expect(r0.amt("lt-income-tax")).toBe(12463);
    expect(r.amt("lt-income-tax")).toBe(13709.3);
    expect(r.amt("lt-income-tax") - r0.amt("lt-income-tax")).toBeCloseTo(0.2 * 6231.5, 2); // 1,246.30
    expect(r0.amt("lt-vsd")).toBe(7801.84);
    expect(r.amt("lt-vsd")).toBe(8582.02);
    expect(r0.amt("lt-psd")).toBe(4349.59);
    expect(r.amt("lt-psd")).toBe(4784.55);
  });

  it("employer contributions on the whole bonus", () => {
    const r = run(LT, 68546.5, D);
    expect(r.amt("lt-unemployment-employer")).toBe(897.96);
    expect(r.amt("lt-accident-employer")).toBe(95.97);
    expect(r.amt("lt-guarantee-fund")).toBe(109.67);
    expect(r.amt("lt-ltdf")).toBe(109.67);
  });
});

describe("lt 2026 — 10 % bonus that crosses the 138,729 ceiling and the 32 % GPM band", () => {
  const D = "2026-06-01";

  it("EUR 130,000 + 10 % = 143,000: VSD and the employer's unemployment and accident stop at the ceiling; PSD and the funds do not", () => {
    const b = withBonus("lt", 130000, 10, D);
    expect(b.gross).toBe(toMinor(143000));
    expect(b.employee.net).toBe(netMinor(143000, [31887.1, 17368.87, 9981.4]));
    const r = run(LT, 143000, D);
    const r0 = run(LT, 130000, D);
    expect(r0.amt("lt-income-tax")).toBe(28338.13);
    expect(r.amt("lt-income-tax")).toBe(31887.1);
    expect(r.amt("lt-income-tax") - r0.amt("lt-income-tax")).toBeCloseTo(0.25 * 8729 + 0.32 * 4271, 2); // 3,548.97
    expect(r0.amt("lt-vsd")).toBe(16276);
    expect(r.amt("lt-vsd")).toBe(17368.87);
    expect(r0.amt("lt-psd")).toBe(9074);
    expect(r.amt("lt-psd")).toBe(9981.4);
    expect(r0.amt("lt-unemployment-employer")).toBe(1703);
    expect(r.amt("lt-unemployment-employer")).toBe(1817.35);
    expect(r0.amt("lt-accident-employer")).toBe(182);
    expect(r.amt("lt-accident-employer")).toBe(194.22);
    expect(r.amt("lt-guarantee-fund")).toBe(228.8);
    expect(r.amt("lt-ltdf")).toBe(228.8);
  });
});
