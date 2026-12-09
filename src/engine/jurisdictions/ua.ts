/**
 * Ukraine, annual, employee on an indefinite full-time contract, resident, general regime (not Diia.City), pay spread
 * evenly over the year. PIT and the military levy are flat rates on the whole pay; the employee pays no ESV. The employer's
 * ESV is charged monthly on the pay, no less than the minimum wage and no more than 20 x the minimum wage, so on the year
 * it is 12 x the monthly figure.
 */
import { z } from "zod";
import { mulRate, toMinor, type Minor } from "../money";
import type { Jurisdiction, NotModelled, RulesFor } from "../types";
import { lineMaker } from "./usStates";

const Rate = z.number().min(0).max(1);

export const UaParams = z.object({
  pit: Rate,
  militaryLevy: Rate,
  esv: z.object({ rate: Rate, minimumWage: z.number().positive(), capMultiple: z.number().positive() }),
});
export type UaParams = z.infer<typeof UaParams>;

export const ua: Jurisdiction<UaParams> = {
  kind: "ua",
  params: UaParams,
  employee(gross: Minor, rules: RulesFor<UaParams>) {
    const p = rules.params;
    const line = lineMaker(rules.source);
    const monthlyFloor = toMinor(p.esv.minimumWage);
    const monthlyCap = toMinor(p.esv.minimumWage * p.esv.capMultiple);
    // Exactly 12 x the monthly figure: rate on the monthly base, rounded to the kopiyka, times twelve.
    const base = Math.min(Math.max(gross / 12, monthlyFloor), monthlyCap);
    const esv = mulRate(Math.round(base) as Minor, p.esv.rate) * 12;
    const notModelled: NotModelled[] = [
      { id: "ua-psp", label: "Social tax benefit (PSP)", reason: "applies only to months with pay under about 4,660 and needs a written application" },
      { id: "ua-diia-city", label: "Diia.City special regime", reason: "optional regime for qualifying IT companies; the general regime is modelled" },
    ];
    return {
      incomeTax: [line("ua-income-tax", "Personal income tax (PIT)", mulRate(gross, p.pit)), line("ua-military-levy", "Military levy", mulRate(gross, p.militaryLevy))],
      social: [],
      employer: [line("ua-esv-employer", "Unified social contribution (ESV) — employer", esv as Minor)],
      notModelled,
    };
  },
};
