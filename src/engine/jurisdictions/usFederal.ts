/** US federal income tax (single), FICA, Additional Medicare and FUTA. */
import { z } from "zod";
import { toMinor, type Minor } from "../money";
import { applyBrackets, cappedContribution } from "../primitives";
import { band, bracketsFromYaml } from "../taxlib";
import type { Jurisdiction, Line, RulesFor } from "../types";

export const BracketsYaml = z
  .array(z.object({ upTo: z.number().positive().nullable(), rate: z.number().min(0).max(1) }))
  .min(1);

export const UsFederalParams = z.object({
  standardDeduction: z.number().nonnegative(),
  brackets: BracketsYaml,
  socialSecurity: z.object({ rate: z.number(), wageBase: z.number().positive() }),
  medicare: z.object({ rate: z.number() }),
  additionalMedicare: z.object({ rate: z.number(), threshold: z.number().positive() }),
  futa: z.object({ grossRate: z.number(), normalCredit: z.number(), wageBase: z.number().positive() }),
});
export type UsFederalParams = z.infer<typeof UsFederalParams>;

export const usFederal: Jurisdiction<UsFederalParams> = {
  kind: "us-federal",
  params: UsFederalParams,
  employee(gross: Minor, rules: RulesFor<UsFederalParams>) {
    const p = rules.params;
    const src = rules.source;
    const line = (id: string, label: string, amount: Minor): Line => ({ id, label, amount, source: src });
    const taxable = Math.max(0, gross - toMinor(p.standardDeduction)) as Minor;
    const ssBase = toMinor(p.socialSecurity.wageBase);
    const ss = cappedContribution(gross, p.socialSecurity.rate, ssBase);
    const medicare = cappedContribution(gross, p.medicare.rate);
    const addl = band(gross, toMinor(p.additionalMedicare.threshold), null, p.additionalMedicare.rate);
    const futaRate = p.futa.grossRate - p.futa.normalCredit;

    const social = [line("us-social-security", "Social Security (6.2%)", ss), line("us-medicare", "Medicare (1.45%)", medicare)];
    if (addl > 0) social.push(line("us-additional-medicare", "Additional Medicare (0.9%)", addl));
    return {
      taxable,
      incomeTax: [line("us-income-tax", "Federal income tax", applyBrackets(taxable, bracketsFromYaml(p.brackets)))],
      social,
      employer: [
        line("us-social-security-employer", "Social Security — employer", ss),
        line("us-medicare-employer", "Medicare — employer", medicare),
        line("us-futa", "Federal unemployment (FUTA)", cappedContribution(gross, futaRate, toMinor(p.futa.wageBase))),
      ],
    };
  },
};
