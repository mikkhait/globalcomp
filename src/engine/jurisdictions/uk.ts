/**
 * UK (England/Wales/NI rates — not Scotland), annual: income tax with tapered personal allowance,
 * Class 1 NI (employee + employer), auto-enrolment employer pension minimum, apprenticeship levy.
 */
import { z } from "zod";
import { mulRate, toMinor, type Minor } from "../money";
import { applyBrackets } from "../primitives";
import { band, bracketsFromYaml, taper } from "../taxlib";
import type { Jurisdiction, RulesFor } from "../types";
import { BracketsYaml } from "./usFederal";
import { lineMaker } from "./usStates";

export const UkParams = z.object({
  personalAllowance: z.object({ amount: z.number(), taperStart: z.number(), taperEnd: z.number() }),
  /** Bands on taxable income (gross − personal allowance). */
  brackets: BracketsYaml,
  employeeNi: z.object({ primaryThreshold: z.number(), upperEarningsLimit: z.number(), mainRate: z.number(), upperRate: z.number() }),
  employerNi: z.object({ secondaryThreshold: z.number(), rate: z.number() }),
  pension: z.object({ employerRate: z.number(), trigger: z.number(), lower: z.number(), upper: z.number() }),
  apprenticeshipLevy: z.object({ established: z.number().min(0).max(1), small: z.number().min(0).max(1) }),
});
export type UkParams = z.infer<typeof UkParams>;

export const uk: Jurisdiction<UkParams> = {
  kind: "uk",
  params: UkParams,
  employee(gross: Minor, rules: RulesFor<UkParams>, ctx) {
    const p = rules.params;
    const line = lineMaker(rules.source);
    const pa = taper(toMinor(p.personalAllowance.amount), gross, toMinor(p.personalAllowance.taperStart), toMinor(p.personalAllowance.taperEnd), 0 as Minor);
    const taxable = Math.max(0, gross - pa) as Minor;
    const tax = applyBrackets(taxable, bracketsFromYaml(p.brackets));
    const uel = toMinor(p.employeeNi.upperEarningsLimit);
    const ni = (band(gross, toMinor(p.employeeNi.primaryThreshold), uel, p.employeeNi.mainRate) + band(gross, uel, null, p.employeeNi.upperRate)) as Minor;

    const employer = [
      line("uk-ni-employer", "Employer National Insurance (15%)", band(gross, toMinor(p.employerNi.secondaryThreshold), null, p.employerNi.rate)),
    ];
    const pension = gross >= toMinor(p.pension.trigger) ? band(gross, toMinor(p.pension.lower), toMinor(p.pension.upper), p.pension.employerRate) : (0 as Minor);
    employer.push(line("uk-pension-employer", "Workplace pension — employer minimum (3% of qualifying earnings)", pension));
    const levy = ctx.employerSize === "small" ? p.apprenticeshipLevy.small : p.apprenticeshipLevy.established;
    if (levy > 0) employer.push(line("uk-apprenticeship-levy", "Apprenticeship Levy (pay bill > £3M)", mulRate(gross, levy)));
    return {
      taxable,
      incomeTax: [line("uk-income-tax", "UK income tax", tax)],
      social: [line("uk-ni", "Employee National Insurance", ni)],
      employer,
      notModelled: [
        { id: "uk-employment-allowance", label: "Employment Allowance (£10,500 off employer NI)", reason: "company-level, once per employer" },
      ],
    };
  },
};
