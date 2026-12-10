/**
 * Poland, annual, employee on an employment contract (umowa o prace), single, standard cost of obtaining
 * revenue, no PPK. Social contributions follow the ZUS rules (pension and disability stop at the 30x ceiling,
 * sickness and health do not); health is not deductible from PIT; PIT base and tax round to whole PLN
 * (Ordynacja podatkowa art. 63 § 1) and the solidarity levy is 4 % of income over PLN 1,000,000.
 */
import { z } from "zod";
import { mulRate, toMinor, type Minor } from "../money";
import type { Jurisdiction, NotModelled, RulesFor } from "../types";
import { lineMaker } from "./usStates";

const Rate = z.number().min(0).max(1);
const Pair = z.object({ employee: Rate, employer: Rate });

export const PlParams = z.object({
  tax: z.object({
    /** Upper end of the first band; above it the second rate applies. */
    threshold: z.number().positive(),
    lowRate: Rate,
    highRate: Rate,
    /** Kwota zmniejszajaca podatek: subtracted from the tax on the first band. */
    reduction: z.number().nonnegative(),
    /** Koszty uzyskania przychodu, standard employment: monthly amount and the yearly maximum. */
    costOfRevenue: z.object({ monthly: z.number().nonnegative(), annualMax: z.number().nonnegative() }),
    solidarityLevy: z.object({ rate: Rate, threshold: z.number().positive() }),
  }),
  contributions: z.object({
    pension: Pair,
    disability: Pair,
    sicknessEmployee: Rate,
    healthRate: Rate,
    /** 30x average wage: annual ceiling for pension and disability only. */
    ceiling: z.number().positive(),
    /** Accident insurance: up to 9 insured vs the IT group rate from 10 insured. */
    accident: z.object({ small: Rate, established: Rate }),
    labourFund: Rate,
    solidarityFund: Rate,
    fgsp: Rate,
  }),
});
export type PlParams = z.infer<typeof PlParams>;

/** Art. 63 § 1 Ordynacja podatkowa: whole zlotys, 50 grosze and over round up. Input and output in grosze. */
const wholeZloty = (m: number): number => Math.round(m / 100) * 100;

export const pl: Jurisdiction<PlParams> = {
  kind: "pl",
  params: PlParams,
  employee(gross: Minor, rules: RulesFor<PlParams>, ctx) {
    const { tax: t, contributions: c } = rules.params;
    const line = lineMaker(rules.source);
    const capped = Math.min(gross, toMinor(c.ceiling)) as Minor;

    const pension = mulRate(capped, c.pension.employee);
    const disability = mulRate(capped, c.disability.employee);
    const sickness = mulRate(gross, c.sicknessEmployee);
    const social = pension + disability + sickness;
    const health = mulRate((gross - social) as Minor, c.healthRate);

    const costOfRevenue = Math.min(toMinor(t.costOfRevenue.monthly * 12), toMinor(t.costOfRevenue.annualMax));
    const income = Math.max(0, gross - costOfRevenue - social);
    const base = wholeZloty(income);
    const threshold = toMinor(t.threshold);
    const raw = base <= threshold ? mulRate(base as Minor, t.lowRate) - toMinor(t.reduction) : mulRate(threshold, t.lowRate) - toMinor(t.reduction) + mulRate((base - threshold) as Minor, t.highRate);
    const tax = wholeZloty(Math.max(0, raw));
    const levyBase = Math.max(0, base - toMinor(t.solidarityLevy.threshold));
    const levy = wholeZloty(mulRate(levyBase as Minor, t.solidarityLevy.rate));

    const accidentRate = ctx.employerSize === "small" ? c.accident.small : c.accident.established;
    const incomeTax = [line("pl-income-tax", "Polish income tax (PIT)", tax as Minor)];
    if (levy > 0) incomeTax.push(line("pl-solidarity-levy", "Solidarity levy (income over PLN 1M)", levy as Minor));

    const notModelled: NotModelled[] = [
      { id: "pl-ppk", label: "Employee capital plans (PPK), employer 1.5%", reason: "the employee may opt out; participation is the employee's choice" },
    ];
    return {
      incomeTax,
      social: [
        line("pl-pension", "Pension contribution", pension),
        line("pl-disability", "Disability contribution", disability),
        line("pl-sickness", "Sickness contribution", sickness),
        line("pl-health", "Health insurance (NFZ), not deductible", health),
      ],
      employer: [
        line("pl-pension-employer", "Pension contribution — employer", mulRate(capped, c.pension.employer)),
        line("pl-disability-employer", "Disability contribution — employer", mulRate(capped, c.disability.employer)),
        line("pl-accident", "Accident insurance", mulRate(gross, accidentRate)),
        line("pl-labour-fund", "Labour Fund", mulRate(gross, c.labourFund)),
        line("pl-solidarity-fund", "Solidarity Fund", mulRate(gross, c.solidarityFund)),
        line("pl-fgsp", "Guaranteed Employee Benefits Fund (FGŚP)", mulRate(gross, c.fgsp)),
      ],
      notModelled,
    };
  },
};
