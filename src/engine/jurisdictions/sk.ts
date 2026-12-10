/**
 * Slovakia, annual, employee on an indefinite contract, resident, single, no children, pay spread evenly over the year.
 *
 * Tax (zakon 595/2003): base = pay minus the insurance the employee pays (§5(8)); non-taxable part of the base
 * (§11(2)) = 21.0 x the living minimum up to 91.8 x, then 51.6 x minus a third of the base, never below zero; 19 / 25 /
 * 30 / 35 % bands at 154.8 / 212.4 / 264 x the living minimum (§15); every figure to two decimals, half up (§47).
 * Contributions: each fund separately, rounded down to the cent; funds are capped at the monthly assessment-base
 * ceiling (here x 12), health and accident insurance are not.
 */
import { z } from "zod";
import { toMinor, type Minor } from "../money";
import type { Jurisdiction, RulesFor } from "../types";
import { lineMaker } from "./usStates";

const Rate = z.number().min(0).max(1);
const Multiple = z.number().positive();

export const SkParams = z.object({
  /** Living minimum valid on 1 January of the tax year (EUR a month). Every threshold is a multiple of it. */
  livingMinimum: z.number().positive(),
  nonTaxablePart: z.object({ flat: Multiple, phaseOutStart: Multiple, intercept: Multiple, divisor: z.number().positive() }),
  /** Band edges as multiples of the living minimum, ascending; there is one more rate than edges. */
  bandEdges: z.array(Multiple).min(1),
  bandRates: z.array(Rate).min(2),
  /** Monthly assessment-base ceiling for the funds (EUR). */
  monthlyCeiling: z.number().positive(),
  employee: z.object({ sickness: Rate, oldAge: Rate, disability: Rate, unemployment: Rate, health: Rate }),
  employer: z.object({
    sickness: Rate,
    oldAge: Rate,
    disability: Rate,
    unemployment: Rate,
    guarantee: Rate,
    reserveFund: Rate,
    accident: Rate,
    health: Rate,
  }),
});
export type SkParams = z.infer<typeof SkParams>;

/** §47: two decimals, half up, on a value in cents. */
const roundCents = (cents: number): number => Math.round(cents);
/** Contributions are rounded down to the cent. */
const floorRate = (cents: number, rate: number): number => Math.floor((cents * Math.round(rate * 1e6)) / 1e6);

export const sk: Jurisdiction<SkParams> = {
  kind: "sk",
  params: SkParams,
  employee(gross: Minor, rules: RulesFor<SkParams>) {
    const p = rules.params;
    if (p.bandRates.length !== p.bandEdges.length + 1) throw new RangeError("sk: bandRates must have one more entry than bandEdges");
    const line = lineMaker(rules.source);
    const lm = p.livingMinimum;
    const multiple = (m: number): number => roundCents(toMinor(lm) * m);
    const ceiling = toMinor(p.monthlyCeiling) * 12;
    const capped = Math.min(gross, ceiling);

    const e = p.employee;
    const sickness = floorRate(capped, e.sickness);
    const oldAge = floorRate(capped, e.oldAge);
    const disability = floorRate(capped, e.disability);
    const unemployment = floorRate(capped, e.unemployment);
    const health = floorRate(gross, e.health);

    const base = gross - sickness - oldAge - disability - unemployment - health;
    const n = p.nonTaxablePart;
    const nonTaxable = base <= multiple(n.phaseOutStart) ? multiple(n.flat) : Math.max(0, multiple(n.intercept) - roundCents(base / n.divisor));
    const taxable = Math.max(0, base - nonTaxable);

    let tax = 0;
    let lower = 0;
    p.bandEdges.forEach((edge, i) => {
      const upper = multiple(edge);
      if (taxable > lower) tax += (Math.min(taxable, upper) - lower) * p.bandRates[i]!;
      lower = upper;
    });
    if (taxable > lower) tax += (taxable - lower) * p.bandRates.at(-1)!;

    const r = p.employer;
    return {
      incomeTax: [line("sk-income-tax", "Slovak income tax", roundCents(tax) as Minor)],
      social: [
        line("sk-sickness", "Sickness insurance", sickness as Minor),
        line("sk-old-age", "Old-age pension insurance", oldAge as Minor),
        line("sk-disability", "Disability pension insurance", disability as Minor),
        line("sk-unemployment", "Unemployment insurance", unemployment as Minor),
        line("sk-health", "Health insurance", health as Minor),
      ],
      employer: [
        line("sk-sickness-employer", "Sickness insurance — employer", floorRate(capped, r.sickness) as Minor),
        line("sk-old-age-employer", "Old-age pension insurance — employer", floorRate(capped, r.oldAge) as Minor),
        line("sk-disability-employer", "Disability pension insurance — employer", floorRate(capped, r.disability) as Minor),
        line("sk-unemployment-employer", "Unemployment insurance and support financing — employer", floorRate(capped, r.unemployment) as Minor),
        line("sk-guarantee-employer", "Guarantee insurance — employer", floorRate(capped, r.guarantee) as Minor),
        line("sk-reserve-fund", "Solidarity reserve fund — employer", floorRate(capped, r.reserveFund) as Minor),
        line("sk-accident-employer", "Accident insurance — employer", floorRate(gross, r.accident) as Minor),
        line("sk-health-employer", "Health insurance — employer", floorRate(gross, r.health) as Minor),
      ],
    };
  },
};
