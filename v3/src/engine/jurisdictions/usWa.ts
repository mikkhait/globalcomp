/**
 * Washington: no wage income tax. Paid Family & Medical Leave (split employee/employer; employer share
 * only for 50+ employees), WA Cares (employee), L&I workers' comp (hourly, split), employer UI not modelled.
 */
import { z } from "zod";
import { mulRate, toMinor, type Minor } from "../money";
import type { Jurisdiction, NotModelled, RulesFor } from "../types";
import { capped, CappedRate, lineMaker } from "./usStates";

export const UsWaParams = z.object({
  pfml: z.object({
    rate: z.number().min(0).max(1),
    wageBase: z.number().positive(),
    employeeShare: z.number().min(0).max(1),
    employerShare: z.number().min(0).max(1),
  }),
  waCares: CappedRate,
  lni: z.object({
    classCode: z.string(),
    /** Total $/hour for the class (all funds). */
    hourlyTotal: z.number().nonnegative(),
    /** Employee-withheld $/hour (half of Medical Aid + Supplemental Pension). */
    hourlyEmployee: z.number().nonnegative(),
    annualHours: z.number().positive(),
  }),
});
export type UsWaParams = z.infer<typeof UsWaParams>;

export const usWa: Jurisdiction<UsWaParams> = {
  kind: "us-wa",
  params: UsWaParams,
  employee(gross: Minor, rules: RulesFor<UsWaParams>, ctx) {
    const p = rules.params;
    const line = lineMaker(rules.source);
    const pfmlTotal = capped(gross, { rate: p.pfml.rate, wageBase: p.pfml.wageBase });
    const lniEmployee = toMinor(p.lni.hourlyEmployee * p.lni.annualHours);
    const lniEmployer = toMinor((p.lni.hourlyTotal - p.lni.hourlyEmployee) * p.lni.annualHours);
    const employer = [];
    if (ctx.employerSize === "established") {
      employer.push(line("wa-pfml-employer", "WA Paid Leave — employer share (50+ employees)", mulRate(pfmlTotal, p.pfml.employerShare)));
    }
    employer.push(line("wa-lni-employer", `WA L&I workers' comp — employer (class ${p.lni.classCode})`, lniEmployer));
    const notModelled: NotModelled[] = [
      { id: "wa-ui", label: "WA unemployment insurance", reason: "rate is experience-rated per employer; not modelled" },
    ];
    return {
      incomeTax: [],
      social: [
        line("wa-pfml", "WA Paid Family & Medical Leave", mulRate(pfmlTotal, p.pfml.employeeShare)),
        line("wa-cares", "WA Cares long-term care", capped(gross, p.waCares)),
        line("wa-lni", `WA L&I workers' comp — employee (class ${p.lni.classCode})`, lniEmployee),
      ],
      employer,
      notModelled,
    };
  },
};
