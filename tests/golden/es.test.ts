/**
 * Spain 2026, employee on an indefinite full-time contract (general regime, CNAE 62 software), resident, single, no
 * children, under 65, pay spread evenly over the year, no pension-plan contributions. The location is "Spain", so the
 * regional (autonomic) income-tax scale is a data choice: the shipped file uses the Comunidad de Madrid scale; the
 * Cataluña scale is pinned below so the switch is a tested data change. THE REGION IS A PRODUCT DECISION, NOT A CODE ONE.
 *
 * No official annual calculator exists (AEAT's tool computes monthly withholding, not annual liability; the Seguridad
 * Social tools need a login), so expectations are the statute written as arithmetic by an independent Decimal model,
 * from the BOE texts (all read directly on 2026-12-08):
 *   IRPF state scale, 5,550 minimum, 2,000 other expenses, art. 20 reduction: Ley 35/2006 arts. 63, 57, 19.2.f, 20
 *     (BOE-A-2006-20764); scale and minimum are applied as cuota(scale, base) minus cuota(scale, min(base, minimum)).
 *   Madrid: DL 1/2010 arts. 1-2 as amended by Ley 13/2023 (scale; minimum 5,956.65), https://www.boe.es/buscar/act.php?id=BOCM-m-2010-90068
 *   Cataluña: Codigo tributario art. 611-1 (DL 5/2025) and 611-2 (minimum 5,550), BOE-A-2024-6951
 *   SMI-linked work deduction 2026: Ley 35/2006 DA 61 as worded by RDL 5/2026 art. 28 (BOE-A-2026-3810)
 *   Social security: Orden PJC/297/2026 (BOE-A-2026-7296) arts. 16, 17, 33; max base 5,101.20 a month: RDL 3/2026 (BOE-A-2026-2548);
 *     AT/EP 1.50 % for CNAE 62: RDL 3/2026 DA 61 LGSS tariff. Amounts below the 12 x max base ceiling 61,214.40 a year.
 */
import { describe, expect, it } from "vitest";
import { toMinor } from "../../src/engine/money";
import { es } from "../../src/engine/jurisdictions/es";
import { ScenarioError } from "../../src/engine/types";
import { ds, netMinor, run, withBonus } from "./helpers";

const ES = ["es"];
const D = "2026-06-01";

describe("es 2026 — income tax (Madrid scale)", () => {
  // gross, [state, regional, SMI deduction, total], working
  const cases: [number, number, number, number, string][] = [
    [15000, 0, 0, 0, "net 15,000−975−2,000 = 12,025; art. 20 reduction 7,302 → base 4,723 (below both minima)"],
    [18000, 516.75, 427.79, 534.85, "test value 16,830 → reduction 3,840.50; base 10,989.50; DA 61: 590.89 − 0.2×906 = 409.69"],
    [21000, 1262.31, 1072.93, 2335.24, "test 19,635 → reduction 128.25; base 17,506.75; above 20,048.45 no DA 61"],
    [25000, 1761.75, 1536.62, 3298.37, "base 21,375"],
    [40000, 3872.5, 3331.82, 7204.32, "base 35,400"],
    [50000, 5602.25, 4957.53, 10559.78, "base 44,750 — inside the Madrid 17.4 % band; the research sheet had 4,957.54 because it truncated the minimum quota 506.315 instead of rounding it half up"],
    [70000, 9324.37, 8514.89, 17839.26, "base 64,003.85 (after solidarity 17.22)"],
    [120000, 20548.84, 18741.63, 39290.47, "base 113,890.39"],
    [400000, 85262.01, 76003.87, 161265.88, "base 393,218.39 — state scale to its 24.5 % band"],
  ];
  for (const [gross, state, regional, total, working] of cases) {
    it(`€${gross.toLocaleString("en")}: state ${state} + Madrid ${regional} = ${total} (${working})`, () => {
      const r = run(ES, gross, D);
      expect(r.amt("es-income-tax-state")).toBe(state);
      expect(r.amt("es-income-tax-regional")).toBe(regional);
      const deduction = r.has("es-work-income-deduction") ? r.amt("es-work-income-deduction") : 0;
      expect(Math.round((state + regional + deduction) * 100) / 100).toBe(total); // the deduction line is negative
    });
  }

  it("SMI-linked deduction: 409.69 at €18,000, capped at the quota at €17,094, nil from €20,048.45", () => {
    expect(run(ES, 18000, D).amt("es-work-income-deduction")).toBe(-409.69);
    // at €17,094 the full 590.89 exceeds the quota (state 295.45 + Madrid 229.78), so the deduction is capped at it and the tax is zero
    expect(run(ES, 17094, D).amt("es-work-income-deduction")).toBe(-525.23);
    expect(run(ES, 20000, D).amt("es-work-income-deduction")).toBe(-9.69); // 590.89 − 0.2 × 2,906
    expect(run(ES, 20048.44, D).has("es-work-income-deduction")).toBe(false);
    expect(run(ES, 20048.45, D).has("es-work-income-deduction")).toBe(false);
  });
});

describe("es 2026 — social security", () => {
  it("€40,000: employee 6.50 %, employer 32.15 %", () => {
    const r = run(ES, 40000, D);
    expect(r.amt("es-contingencias-comunes")).toBe(1880); // 4.70 %
    expect(r.amt("es-unemployment")).toBe(620); // 1.55 %
    expect(r.amt("es-training")).toBe(40); // 0.10 %
    expect(r.amt("es-mei")).toBe(60); // 0.15 %
    expect(r.has("es-solidarity")).toBe(false);
    expect(r.amt("es-contingencias-comunes-employer")).toBe(9440); // 23.60 %
    expect(r.amt("es-unemployment-employer")).toBe(2200); // 5.50 %
    expect(r.amt("es-fogasa")).toBe(80); // 0.20 %
    expect(r.amt("es-training-employer")).toBe(240); // 0.60 %
    expect(r.amt("es-mei-employer")).toBe(300); // 0.75 %
    expect(r.amt("es-accident-employer")).toBe(600); // 1.50 % CNAE 62
    expect(r.employerTotal).toBe(12860); // 32.15 %
  });

  it("the 12 x 5,101.20 = 61,214.40 ceiling: contributions stop, solidarity starts", () => {
    const edge = run(ES, 61214.4, D);
    expect(edge.amt("es-contingencias-comunes")).toBe(2877.08);
    expect(edge.amt("es-unemployment")).toBe(948.82);
    expect(edge.amt("es-training")).toBe(61.21);
    expect(edge.amt("es-mei")).toBe(91.82);
    expect(edge.has("es-solidarity")).toBe(false);
    const over = run(ES, 70000, D);
    expect(over.amt("es-contingencias-comunes")).toBe(2877.08);
    expect(over.amt("es-solidarity")).toBe(17.22); // 0.19 % × 6,121.44 + 0.21 % × 2,664.16 (tranches 5,101.20-5,611.32-7,651.80)
    expect(over.amt("es-solidarity-employer")).toBe(86.48); // 0.96 % and 1.04 %
  });

  it("top solidarity tranche: €120,000 and €400,000", () => {
    expect(run(ES, 120000, D).amt("es-solidarity")).toBe(130.68);
    expect(run(ES, 120000, D).amt("es-solidarity-employer")).toBe(657.2);
    expect(run(ES, 400000, D).amt("es-solidarity")).toBe(802.68);
    expect(run(ES, 400000, D).amt("es-solidarity-employer")).toBe(4073.2);
    expect(run(ES, 400000, D).employerTotal).toBe(23753.64);
  });
});

describe("es — region is data", () => {
  it("the Cataluña scale and 5,550 minimum change the regional line and nothing else", () => {
    const rules = ds.componentRules.get("es")![0]!;
    const catalunya = {
      ...rules,
      params: {
        ...rules.params,
        region: {
          name: "Cataluña",
          minimum: 5550,
          scale: [
            { from: 0, fee: 0, rate: 0.095 },
            { from: 12500, fee: 1187.5, rate: 0.125 },
            { from: 22000, fee: 2375, rate: 0.16 },
            { from: 33000, fee: 4135, rate: 0.19 },
            { from: 53000, fee: 7935, rate: 0.215 },
            { from: 90000, fee: 15890, rate: 0.235 },
            { from: 120000, fee: 22940, rate: 0.245 },
            { from: 175000, fee: 36415, rate: 0.255 },
          ],
        },
      },
    };
    const parsed = es.params!.parse(catalunya.params);
    const lines = (g: number) => es.employee(toMinor(g), { ...catalunya, params: parsed } as any, { date: D, employerSize: "established", prior: { incomeTax: [], social: [], employer: [] } });
    const regional = (g: number) => lines(g).incomeTax.find((l) => l.id === "es-income-tax-regional")!.amount / 100;
    expect(regional(25000)).toBe(1769.63);
    expect(regional(60000)).toBe(7644.25);
    expect(regional(400000)).toBe(91533.44);
  });
});

describe("es dates", () => {
  it("no rules before 2026", () => {
    expect(() => run(ES, 50000, "2025-12-31")).toThrow(ScenarioError);
  });
  it("2027 reuses the 2026 rules and says so (the 2027 contribution order is not published)", () => {
    const r = run(ES, 50000, "2027-03-01");
    expect(r.stale.map((s) => s.component)).toEqual(["es"]);
  });
});

/**
 * Bonus (design spec section 5), Spain, Madrid scale. Hand-worked by an independent Decimal model from the BOE texts cited
 * above (no engine code); IRPF cuotas are rounded half up to the cent before the minimum's cuota is subtracted, as in the
 * table above. The bonus is part of the annual retribucion: it is in the contribution base (up to the ceiling), deducted
 * with the social security from the IRPF base, and taxed on the same scales. The model spreads pay evenly over 12 months, so
 * the monthly maximum base of 5,101.20 applies as 61,214.40 a year; a bonus paid in one month would hit the monthly ceiling
 * sooner and is not modelled.
 *
 * Plain engineer L4 at P50: base EUR 59,225 + 10 % bonus 5,922.50 = EUR 65,147.50, which crosses the ceiling 61,214.40.
 *  Employee SS at gross: common 4.70 % × 61,214.40 = 2,877.08, unemployment 1.55 % = 948.82, training 0.10 % = 61.21, MEI 0.15 % =
 *   91.82, solidarity 0.19 % × (65,147.50 − 61,214.40 = 3,933.10) = 7.47 (below the 5,611.32 × 12 tranche edge); total 3,986.40.
 *   At base (under the ceiling): 2,783.58 + 917.99 + 59.23 + 88.84 = 3,849.64, no solidarity.
 *  IRPF base: 65,147.50 − 3,986.40 − 2,000 = 59,161.10 (base case 53,375.36). State: scale 4,362.75 + 18.5 % × (59,161.10 − 35,200) =
 *   8,795.55, minus the cuota on the 5,550 minimum 9.5 % × 5,550 = 527.25 → 8,268.30 (base case 7,197.94). Madrid: scale 7,651.10 +
 *   20.5 % × (59,161.10 − 57,320.40) = 8,028.44, minus the cuota on the 5,956.65 minimum 8.5 % × 5,956.65 = 506.32 (506.31525 half up)
 *   → 7,522.12 (base case 6,458.34). The state bonus stays inside the 18.5 % band; the Madrid bonus straddles the 57,320.40 edge,
 *   17.4 % × 3,945.04 + 20.5 % × 1,840.70 = 1,063.78.
 *  Employer SS at gross: 23.60 % × 61,214.40 = 14,446.60, 5.50 % = 3,366.79, FOGASA 0.20 % = 122.43, training 0.60 % = 367.29,
 *   MEI 0.75 % = 459.11, accident 1.50 % = 918.22, solidarity 0.96 % × 3,933.10 = 37.76 (base 13,977.10, 3,257.38, 118.45, 355.35,
 *   444.19, 888.38).
 */
describe("es 2026 — 10 % bonus on an L4 P50 base of EUR 59,225", () => {
  const D = "2026-06-01";
  const GROSS = 65147.5;

  it("the bonus is added to annual gross and the take-home is gross minus the hand-worked chain", () => {
    const b = withBonus("es", 59225, 10, D);
    expect(b.gross).toBe(toMinor(GROSS));
    expect(b.employee.net).toBe(netMinor(GROSS, [8268.3, 7522.12, 2877.08, 948.82, 61.21, 91.82, 7.47]));
  });

  it("IRPF takes the bonus on the ordinary state and Madrid scales, after the social security it adds", () => {
    const r = run(ES, GROSS, D);
    const r0 = run(ES, 59225, D);
    expect(r0.amt("es-income-tax-state")).toBe(7197.94);
    expect(r0.amt("es-income-tax-regional")).toBe(6458.34);
    expect(r.amt("es-income-tax-state")).toBe(8268.3);
    expect(r.amt("es-income-tax-regional")).toBe(7522.12);
    // both IRPF bases (53,375.36 -> 59,161.10) sit in the state 18.5 % band: 18.5 % × 5,785.74 = 1,070.36
    expect(r.amt("es-income-tax-state") - r0.amt("es-income-tax-state")).toBeCloseTo(0.185 * (59161.1 - 53375.36), 1);
    // the Madrid bonus crosses 57,320.40: 17.4 % on 3,945.04, 20.5 % on 1,840.70
    expect(r.amt("es-income-tax-regional") - r0.amt("es-income-tax-regional")).toBeCloseTo(0.174 * 3945.04 + 0.205 * 1840.7, 1);
    expect(r.has("es-work-income-deduction")).toBe(false);
  });

  it("the bonus pushes contributions into the 61,214.40 ceiling and starts the solidarity contribution", () => {
    const r = run(ES, GROSS, D);
    const r0 = run(ES, 59225, D);
    expect(r0.amt("es-contingencias-comunes")).toBe(2783.58);
    expect(r.amt("es-contingencias-comunes")).toBe(2877.08);
    expect(r0.amt("es-unemployment")).toBe(917.99);
    expect(r.amt("es-unemployment")).toBe(948.82);
    expect(r0.amt("es-training")).toBe(59.23);
    expect(r.amt("es-training")).toBe(61.21);
    expect(r0.amt("es-mei")).toBe(88.84);
    expect(r.amt("es-mei")).toBe(91.82);
    expect(r0.has("es-solidarity")).toBe(false);
    expect(r.amt("es-solidarity")).toBe(7.47);
    expect(r.amt("es-contingencias-comunes-employer")).toBe(14446.6);
    expect(r0.amt("es-contingencias-comunes-employer")).toBe(13977.1);
    expect(r.amt("es-unemployment-employer")).toBe(3366.79);
    expect(r.amt("es-fogasa")).toBe(122.43);
    expect(r.amt("es-training-employer")).toBe(367.29);
    expect(r.amt("es-mei-employer")).toBe(459.11);
    expect(r.amt("es-accident-employer")).toBe(918.22);
    expect(r.amt("es-solidarity-employer")).toBe(37.76);
  });
});
