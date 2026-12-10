/**
 * Poland, B2B sole trader (JDG) on the flat 19% income tax ("podatek liniowy"), annual.
 *
 * `gross` is the year's invoiced revenue. Assumptions (design spec section 5, reported as notModelled):
 * zero deductible business expenses, standard (not preferential) ZUS, VAT passed through. Not a payroll
 * model, so this jurisdiction produces no employer lines; the invoice is the company's whole cost.
 *
 *  - ZUS social: fixed monthly base × rate for pension, disability, accident, Labour Fund; each monthly
 *    amount rounded to the grosz as ZUS bills it, then × 12. Voluntary sickness insurance is excluded.
 *  - Health: rate × (revenue − ZUS social), never below 12 × the monthly minimum.
 *  - Income tax: rate × (revenue − ZUS social − health), the health part deductible only up to the annual
 *    limit; base and tax each rounded to whole zloty, as the PIT-36L is filed.
 */
import { z } from "zod";
import { mulRate, toMinor, type Minor } from "../money";
import type { Jurisdiction, RulesFor } from "../types";
import { lineMaker } from "./usStates";

const Rate = z.number().min(0).max(1);

export const PlB2bParams = z.object({
  zus: z.object({
    /** Monthly contribution base, major units (60% of the forecast average wage for the standard scheme). */
    monthlyBase: z.number().positive(),
    pension: Rate,
    disability: Rate,
    accident: Rate,
    labourFund: Rate,
  }),
  health: z.object({
    rate: Rate,
    /** Monthly base is never below this (the minimum wage), major units. */
    minimumMonthlyBase: z.number().positive(),
    /** Rate applied to the minimum base for the minimum monthly contribution. */
    minimumRate: Rate,
    /** Most health contribution deductible from income in the year, major units. */
    deductionLimit: z.number().positive(),
  }),
  incomeTax: z.object({ rate: Rate }),
});
export type PlB2bParams = z.infer<typeof PlB2bParams>;

const wholeZloty = (m: Minor): Minor => (Math.round(m / 100) * 100) as Minor;

export const plB2b: Jurisdiction<PlB2bParams> = {
  kind: "pl-b2b",
  params: PlB2bParams,
  employee(gross: Minor, rules: RulesFor<PlB2bParams>) {
    const p = rules.params;
    const line = lineMaker(rules.source);

    const base = toMinor(p.zus.monthlyBase);
    const zus = (id: string, label: string, rate: number) => line(id, label, (mulRate(base, rate) * 12) as Minor);
    const social = [
      zus("pl-b2b-zus-pension", "ZUS pension (emerytalna)", p.zus.pension),
      zus("pl-b2b-zus-disability", "ZUS disability (rentowa)", p.zus.disability),
      zus("pl-b2b-zus-accident", "ZUS accident (wypadkowa)", p.zus.accident),
      zus("pl-b2b-zus-labour-fund", "ZUS Labour Fund and Solidarity Fund", p.zus.labourFund),
    ];
    const zusTotal = social.reduce((t, l) => t + l.amount, 0) as Minor;

    const income = (gross - zusTotal) as Minor;
    const healthMinimum = (mulRate(toMinor(p.health.minimumMonthlyBase), p.health.minimumRate) * 12) as Minor;
    const health = Math.max(mulRate(income, p.health.rate), healthMinimum) as Minor;
    social.push(line("pl-b2b-health", "Health contribution (on income)", health));

    const deductibleHealth = Math.min(health, toMinor(p.health.deductionLimit));
    const taxable = wholeZloty(Math.max(0, income - deductibleHealth) as Minor);
    const tax = wholeZloty(mulRate(taxable, p.incomeTax.rate));

    return {
      taxable,
      incomeTax: [line("pl-b2b-income-tax", "Income tax (flat rate, liniowy)", tax)],
      social,
      employer: [],
      notModelled: [
        { id: "pl-b2b-business-expenses", label: "Deductible business expenses", reason: "assumed zero (design spec section 5)" },
        { id: "pl-b2b-preferential-zus", label: "Preferential ZUS (ulga na start, 30% base, mały ZUS plus)", reason: "standard contributions assumed (design spec section 5)" },
        { id: "pl-b2b-sickness", label: "Voluntary sickness insurance (chorobowe)", reason: "optional; standard ZUS here means the compulsory contributions only" },
        { id: "pl-b2b-vat", label: "VAT", reason: "passed through to the tax office; the invoice amount equals the company's cost (design spec section 5)" },
      ],
    };
  },
};
