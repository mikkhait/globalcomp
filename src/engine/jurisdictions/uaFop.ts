/**
 * Ukraine, FOP (sole trader) in single-tax group 3 without VAT, annual.
 *
 * `gross` is the year's revenue. Single tax and military levy are percentages of revenue; ESV ("for yourself")
 * is the fixed minimum, 22% of the minimum wage per month. Assumptions (design spec section 5, reported as
 * notModelled): zero deductible expenses (irrelevant to a revenue-based tax, but stated), not a VAT payer,
 * ESV at the minimum. Group 3 stops above the annual revenue limit; the engine refuses rather than
 * guess at the 15% regime that applies beyond it.
 */
import { z } from "zod";
import { mulRate, toMinor, type Minor } from "../money";
import { ScenarioError, type Jurisdiction, type RulesFor } from "../types";
import { lineMaker } from "./usStates";

const Rate = z.number().min(0).max(1);

export const UaFopParams = z.object({
  singleTax: z.object({ rate: Rate, annualRevenueLimit: z.number().positive() }),
  militaryLevy: z.object({ rate: Rate }),
  esv: z.object({ minimumWage: z.number().positive(), rate: Rate }),
});
export type UaFopParams = z.infer<typeof UaFopParams>;

export const uaFop: Jurisdiction<UaFopParams> = {
  kind: "ua-fop",
  params: UaFopParams,
  employee(gross: Minor, rules: RulesFor<UaFopParams>) {
    const p = rules.params;
    const line = lineMaker(rules.source);
    const limit = toMinor(p.singleTax.annualRevenueLimit);
    if (gross > limit) {
      throw new ScenarioError("MODEL_NOT_APPLICABLE", `FOP group 3 is limited to ${p.singleTax.annualRevenueLimit} UAH of revenue a year`);
    }
    const esvMonthly = mulRate(toMinor(p.esv.minimumWage), p.esv.rate);
    return {
      incomeTax: [
        line("ua-fop-single-tax", "Single tax (group 3, on revenue)", mulRate(gross, p.singleTax.rate)),
        line("ua-fop-military-levy", "Military levy (on revenue)", mulRate(gross, p.militaryLevy.rate)),
      ],
      social: [line("ua-fop-esv", "ESV at the minimum (unified social contribution)", (esvMonthly * 12) as Minor)],
      employer: [],
      notModelled: [
        { id: "ua-fop-business-expenses", label: "Deductible business expenses", reason: "assumed zero (design spec section 5); group 3 tax is on revenue regardless" },
        { id: "ua-fop-vat", label: "VAT and the 3% VAT-payer rate", reason: "VAT is passed through; the 5% non-VAT rate is assumed (design spec section 5)" },
        { id: "ua-fop-esv-base", label: "ESV above the minimum", reason: "standard minimum contribution assumed (design spec section 5)" },
      ],
    };
  },
};
