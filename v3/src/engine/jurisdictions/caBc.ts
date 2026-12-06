/**
 * British Columbia, single resident, annual. Runs after `ca-federal`: reads federal taxable income
 * (ctx.prior.taxable) and the base-CPP / EI lines for the 5.60%-rate credits.
 * Employer: EHT (established only) and WorkSafeBC (when its cap is sourced; otherwise notModelled).
 */
import { z } from "zod";
import { mulRate, toMinor, type Minor } from "../money";
import { applyBrackets } from "../primitives";
import { bracketsFromYaml } from "../taxlib";
import { ScenarioError, type Jurisdiction, type JurisdictionContext, type NotModelled, type RulesFor } from "../types";
import { BracketsYaml } from "./usFederal";
import { capped, lineMaker } from "./usStates";

export const CaBcParams = z.object({
  brackets: BracketsYaml,
  creditRate: z.number().min(0).max(1),
  basicPersonalAmount: z.number().nonnegative(),
  taxReduction: z.object({ amount: z.number(), rate: z.number(), threshold: z.number() }),
  eht: z.object({ established: z.number().min(0).max(1), small: z.number().min(0).max(1) }),
  /** null = the year's max assessable payroll is unsourced → WorkSafeBC is notModelled. */
  workSafeBc: z.object({ classificationUnit: z.string(), rate: z.number(), maxAssessable: z.number().positive() }).nullable(),
});
export type CaBcParams = z.infer<typeof CaBcParams>;

function priorAmount(ctx: JurisdictionContext, id: string): Minor {
  const l = ctx.prior.social.find((x) => x.id === id);
  if (!l) throw new ScenarioError("BAD_RULES", `ca-bc needs "${id}" from ca-federal; list ca-federal before ca-bc`);
  return l.amount;
}

export const caBc: Jurisdiction<CaBcParams> = {
  kind: "ca-bc",
  params: CaBcParams,
  employee(gross: Minor, rules: RulesFor<CaBcParams>, ctx) {
    const p = rules.params;
    const line = lineMaker(rules.source);
    if (ctx.prior.taxable === undefined) throw new ScenarioError("BAD_RULES", "ca-bc needs federal taxable income; list ca-federal first");
    const taxable = ctx.prior.taxable;
    const basic = applyBrackets(taxable, bracketsFromYaml(p.brackets));
    const credits = mulRate((toMinor(p.basicPersonalAmount) + priorAmount(ctx, "cpp-base") + priorAmount(ctx, "ei")) as Minor, p.creditRate);
    const afterCredits = Math.max(0, basic - credits);
    const over = Math.max(0, taxable - toMinor(p.taxReduction.threshold)) as Minor;
    const reduction = Math.min(afterCredits, Math.max(0, toMinor(p.taxReduction.amount) - mulRate(over, p.taxReduction.rate)));
    const tax = (afterCredits - reduction) as Minor;

    const employer = [];
    const ehtRate = ctx.employerSize === "small" ? p.eht.small : p.eht.established;
    if (ehtRate > 0) employer.push(line("bc-eht", "BC Employer Health Tax (payroll > $1.5M)", mulRate(gross, ehtRate)));
    const notModelled: NotModelled[] = [];
    if (p.workSafeBc) {
      employer.push(
        line("bc-worksafebc", `WorkSafeBC (CU ${p.workSafeBc.classificationUnit})`, capped(gross, { rate: p.workSafeBc.rate, wageBase: p.workSafeBc.maxAssessable })),
      );
    } else {
      notModelled.push({ id: "bc-worksafebc", label: "WorkSafeBC premium", reason: "this year's maximum assessable payroll is not sourced" });
    }
    return {
      incomeTax: [line("bc-income-tax", "British Columbia income tax (after BC tax reduction)", tax)],
      social: [],
      employer,
      notModelled,
    };
  },
};
