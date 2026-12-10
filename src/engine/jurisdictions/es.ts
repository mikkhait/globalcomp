/**
 * Spain (common regime), annual, employee on an indefinite full-time contract, resident, single, no children, under 65,
 * pay spread evenly over the year (the 12 monthly bases add up to 12 x the monthly figures).
 *
 * IRPF (Ley 35/2006): net work income = pay - employee social security (art. 19.2.a) - 2,000 other expenses (19.2.f);
 * art. 20 reduction on the net income before the 2,000 (the test value), never below zero; the general taxable base is
 * taxed with the state scale (art. 63) and the regional scale (art. 74), each minus the same scale applied to the part
 * of the base equal to the personal minimum; the SMI-linked deduction of DA 61 comes off the total quota.
 * The regional scale is data (`region`): which autonomous community "Spain" means is a product decision.
 * Social security (Orden PJC/297/2026): contributions on pay up to 12 x the monthly maximum base, solidarity
 * contribution on the part above it in three tranches (1.10 x and 1.50 x the maximum base).
 */
import { z } from "zod";
import { mulRate, toMinor, type Minor } from "../money";
import type { Jurisdiction, NotModelled, RulesFor } from "../types";
import { lineMaker } from "./usStates";

const Rate = z.number().min(0).max(1);
const Pair = z.object({ employee: Rate, employer: Rate });
const Tranche = z.object({ employee: Rate, employer: Rate });

const Scale = z
  .array(z.object({ from: z.number().nonnegative(), fee: z.number().nonnegative(), rate: Rate }))
  .min(1)
  .refine((s) => s[0]!.from === 0 && s.every((r, i) => i === 0 || r.from > s[i - 1]!.from), "scale must start at 0 and ascend");
export type Scale = z.infer<typeof Scale>;

export const EsParams = z.object({
  tax: z.object({
    stateScale: Scale,
    stateMinimum: z.number().positive(),
    otherExpenses: z.number().nonnegative(),
    /** Art. 20: `max` up to edge1, then falls by slope1 per euro to edge2 (where it is atEdge2), then by slope2 per euro to zero at edge3. */
    workReduction: z.object({
      max: z.number().nonnegative(),
      edge1: z.number().positive(),
      slope1: z.number().positive(),
      edge2: z.number().positive(),
      /** Reduction at edge2 (2,364.34 in 2026). */
      atEdge2: z.number().nonnegative(),
      slope2: z.number().positive(),
      edge3: z.number().positive(),
    }),
    /** DA 61: deduction from the quota for low work income: `amount` up to `upTo` gross, falling by phaseOutRate per euro to zero at `until`. */
    lowIncomeDeduction: z.object({ amount: z.number().nonnegative(), upTo: z.number().positive(), phaseOutRate: z.number().positive(), until: z.number().positive() }),
  }),
  region: z.object({ name: z.string().min(1), scale: Scale, minimum: z.number().positive() }),
  contributions: z.object({
    /** Monthly maximum contribution base; 12 x this is the annual ceiling. */
    maxMonthlyBase: z.number().positive(),
    commonContingencies: Pair,
    unemployment: Pair,
    training: Pair,
    mei: Pair,
    /** Employer only. */
    fogasa: Rate,
    /** Accident at work / occupational disease: employer only; 1.50 % for CNAE 62 (software). */
    accident: Rate,
    /** Solidarity contribution tranches above the maximum base: up to 1.10 x, up to 1.50 x, above. */
    solidarity: z.object({ edge1: z.number().positive(), edge2: z.number().positive(), tranches: z.tuple([Tranche, Tranche, Tranche]) }),
  }),
});
export type EsParams = z.infer<typeof EsParams>;

/** Statute scale table: accumulated quota at `from` plus the rate on the rest, rounded once to the cent. */
function scaleQuota(scale: Scale, base: number): number {
  let row = scale[0]!;
  for (const r of scale) if (toMinor(r.from) <= base) row = r;
  return toMinor(row.fee) + mulRate((base - toMinor(row.from)) as Minor, row.rate);
}

/** Quota after subtracting the scale applied to the personal minimum (arts. 63 and 74). */
const quota = (scale: Scale, minimum: number, base: number): number => scaleQuota(scale, base) - scaleQuota(scale, Math.min(base, toMinor(minimum)));

export const es: Jurisdiction<EsParams> = {
  kind: "es",
  params: EsParams,
  employee(gross: Minor, rules: RulesFor<EsParams>) {
    const { tax: t, region, contributions: c } = rules.params;
    const line = lineMaker(rules.source);

    const ceiling = toMinor(c.maxMonthlyBase * 12);
    const capped = Math.min(gross, ceiling) as Minor;
    const edge1 = toMinor(c.solidarity.edge1 * 12);
    const edge2 = toMinor(c.solidarity.edge2 * 12);
    const slices = [Math.max(0, Math.min(gross, edge1) - ceiling), Math.max(0, Math.min(gross, edge2) - edge1), Math.max(0, gross - edge2)] as Minor[];
    const solidarity = (who: "employee" | "employer"): number => slices.reduce((s, slice, i) => s + mulRate(slice, c.solidarity.tranches[i]![who]), 0);

    const social = {
      cc: mulRate(capped, c.commonContingencies.employee),
      unemployment: mulRate(capped, c.unemployment.employee),
      training: mulRate(capped, c.training.employee),
      mei: mulRate(capped, c.mei.employee),
      solidarity: solidarity("employee"),
    };
    const socialTotal = social.cc + social.unemployment + social.training + social.mei + social.solidarity;

    // Net work income and the art. 20 reduction (tested on the income before the 2,000 of other expenses).
    const testValue = gross - socialTotal;
    const r = t.workReduction;
    const at = (major: number): number => toMinor(major);
    let reduction = 0;
    if (testValue <= at(r.edge1)) reduction = at(r.max);
    else if (testValue <= at(r.edge2)) reduction = at(r.max) - mulRate((testValue - at(r.edge1)) as Minor, r.slope1);
    else if (testValue < at(r.edge3)) reduction = at(r.atEdge2) - mulRate((testValue - at(r.edge2)) as Minor, r.slope2);
    const net = Math.max(0, gross - socialTotal - toMinor(t.otherExpenses));
    const base = net - Math.min(Math.max(0, reduction), net);

    const state = quota(t.stateScale, t.stateMinimum, base);
    const regional = quota(region.scale, region.minimum, base);

    // DA 61 deduction: amount up to `upTo` gross, then falls by phaseOutRate per euro until `until`; capped at the quota.
    const d = t.lowIncomeDeduction;
    let deduction = 0;
    if (gross <= at(d.upTo)) deduction = at(d.amount);
    else if (gross < at(d.until)) deduction = at(d.amount) - mulRate((gross - at(d.upTo)) as Minor, d.phaseOutRate);
    deduction = Math.min(Math.max(0, deduction), state + regional);

    const incomeTax = [
      line("es-income-tax-state", "Spanish income tax (IRPF), state scale", state as Minor),
      line("es-income-tax-regional", `Spanish income tax (IRPF), regional scale — ${region.name}`, regional as Minor),
    ];
    if (deduction > 0) incomeTax.push(line("es-work-income-deduction", "Low-income work deduction (DA 61 LIRPF)", -deduction as Minor));

    const er = (rate: number): Minor => mulRate(capped, rate);
    const employerSolidarity = solidarity("employer");
    const employer = [
      line("es-contingencias-comunes-employer", "Common contingencies — employer", er(c.commonContingencies.employer)),
      line("es-unemployment-employer", "Unemployment — employer", er(c.unemployment.employer)),
      line("es-fogasa", "Wage Guarantee Fund (FOGASA)", er(c.fogasa)),
      line("es-training-employer", "Vocational training — employer", er(c.training.employer)),
      line("es-mei-employer", "Intergenerational equity mechanism (MEI) — employer", er(c.mei.employer)),
      line("es-accident-employer", "Accidents at work and occupational disease (CNAE 62)", er(c.accident)),
    ];
    if (employerSolidarity > 0) employer.push(line("es-solidarity-employer", "Solidarity contribution — employer", employerSolidarity as Minor));

    const notModelled: NotModelled[] = [
      { id: "es-regional-credits", label: "Regional tax credits (deducciones autonómicas)", reason: "depend on personal circumstances; none apply to the single, no-dependants scenario" },
      { id: "es-collective-agreement", label: "Collective-agreement items (pluses, sick-pay top-ups)", reason: "set by the employer's convenio" },
    ];
    const socialLines = [
      line("es-contingencias-comunes", "Common contingencies", social.cc as Minor),
      line("es-unemployment", "Unemployment", social.unemployment as Minor),
      line("es-training", "Vocational training", social.training as Minor),
      line("es-mei", "Intergenerational equity mechanism (MEI)", social.mei as Minor),
    ];
    if (social.solidarity > 0) socialLines.push(line("es-solidarity", "Solidarity contribution (pay above the maximum base)", social.solidarity as Minor));

    return { incomeTax, social: socialLines, employer, notModelled };
  },
};
