/** California PIT (single), Mental Health Services Tax, SDI, employer UI/ETT and FUTA credit reduction. */
import { z } from "zod";
import { toMinor, type Minor } from "../money";
import { applyBrackets } from "../primitives";
import { band, bracketsFromYaml } from "../taxlib";
import type { Jurisdiction, RulesFor } from "../types";
import { BracketsYaml } from "./usFederal";
import { capped, CappedRate, lineMaker, workersCompNotModelled } from "./usStates";

export const UsCaParams = z.object({
  standardDeduction: z.number().nonnegative(),
  brackets: BracketsYaml,
  personalExemptionCredit: z.number().nonnegative(),
  mentalHealthServicesTax: z.object({ rate: z.number(), threshold: z.number().positive() }),
  sdi: CappedRate,
  ui: CappedRate,
  ett: CappedRate,
  futaCreditReduction: CappedRate,
});
export type UsCaParams = z.infer<typeof UsCaParams>;

export const usCa: Jurisdiction<UsCaParams> = {
  kind: "us-ca",
  params: UsCaParams,
  employee(gross: Minor, rules: RulesFor<UsCaParams>) {
    const p = rules.params;
    const line = lineMaker(rules.source);
    const taxable = Math.max(0, gross - toMinor(p.standardDeduction)) as Minor;
    const pit = Math.max(0, applyBrackets(taxable, bracketsFromYaml(p.brackets)) - toMinor(p.personalExemptionCredit)) as Minor;
    const mhst = band(taxable, toMinor(p.mentalHealthServicesTax.threshold), null, p.mentalHealthServicesTax.rate);
    const incomeTax = [line("ca-income-tax", "California income tax", pit)];
    if (mhst > 0) incomeTax.push(line("ca-mhst", "CA Mental Health Services Tax (1% over $1M)", mhst));
    return {
      incomeTax,
      social: [line("ca-sdi", "CA State Disability Insurance (SDI)", capped(gross, p.sdi))],
      employer: [
        line("ca-ui", "CA unemployment insurance (new-employer rate)", capped(gross, p.ui)),
        line("ca-ett", "CA Employment Training Tax", capped(gross, p.ett)),
        line("ca-futa-credit-reduction", "FUTA credit reduction (California)", capped(gross, p.futaCreditReduction)),
      ],
      notModelled: [workersCompNotModelled("ca-workers-comp", "California", "bought from private insurers; no published state rate")],
    };
  },
};
