/**
 * Germany, annual, employee in tax class I (single, no children, no church tax), statutory insurance.
 *
 * Income tax follows the BMF Programmablaufplan (PAP) for the Lohnsteuer — the same algorithm the BMF
 * "Lohn- und Einkommensteuerrechner" runs — evaluated for a whole year: Werbungskosten- and
 * Sonderausgaben-Pauschbetrag, the Vorsorgepauschale (pension + health/care, with the unemployment-based
 * minimum), the § 32a EStG tariff, then the Solidaritaetszuschlag with its sliding zone. Every rounding step
 * follows the PAP (floor to the cent for contributions, ceil to the euro for the Vorsorgepauschale, floor to
 * the euro for the tax), so results can be compared to the calculator to the euro.
 *
 * The tariff polynomials are evaluated in BigInt so the PAP's 6-decimal floor on "y"/"z" cannot drift on
 * floating-point error.
 */
import { z } from "zod";
import { mulRate, type Minor } from "../money";
import type { Jurisdiction, NotModelled, RulesFor } from "../types";
import { lineMaker } from "./usStates";

const Rate = z.number().min(0).max(1);
const Amount = z.number().nonnegative();
const Pair = z.object({ employee: Rate, employer: Rate });

export const DeParams = z.object({
  tax: z.object({
    /** Arbeitnehmer-Pauschbetrag (§ 9a EStG). */
    employeeAllowance: Amount,
    /** Sonderausgaben-Pauschbetrag (§ 10c EStG). */
    specialExpensesAllowance: Amount,
    /** § 32a EStG tariff. `zoneN.upTo` is the last whole euro of the zone. */
    tariff: z.object({
      basicAllowance: Amount,
      zone2: z.object({ upTo: Amount, a: z.number(), b: z.number() }),
      zone3: z.object({ upTo: Amount, a: z.number(), b: z.number(), c: z.number() }),
      zone4: z.object({ upTo: Amount, rate: Rate, deduct: z.number() }),
      zone5: z.object({ rate: Rate, deduct: z.number() }),
    }),
    solidarity: z.object({ rate: Rate, slidingRate: Rate, exemption: Amount }),
    /** Vorsorgepauschale parameters as the PAP uses them (reduced health rate: no sick-pay entitlement counted). */
    provision: z.object({ healthRate: Rate, unemploymentMinimumCap: Amount }),
  }),
  contributions: z.object({
    pension: Pair,
    unemployment: Pair,
    /** General health rate, shared equally; the average additional rate is also shared equally. */
    health: z.object({ general: Rate, additional: Rate }),
    /** Long-term care: base rate shared equally; childless surcharge is employee-only. */
    care: z.object({ base: Rate, childlessSurcharge: Rate }),
    /** Insolvenzgeldumlage, employer only, on pay up to the pension ceiling. */
    insolvencyLevy: Rate,
    ceilings: z.object({ pensionUnemployment: Amount, healthCare: Amount }),
  }),
});
export type DeParams = z.infer<typeof DeParams>;

const TEN_THOUSAND = 10000n;

/** Round half away to integer; used only to turn YAML decimals into exact scaled integers. */
const scaled = (x: number, digits: number): bigint => BigInt(Math.round(x * 10 ** digits));

/** § 32a EStG for a whole-euro taxable income; returns whole euros, rounded down. */
export function tariff(x: number, t: DeParams["tax"]["tariff"]): number {
  const X = BigInt(Math.floor(x));
  const gfb = BigInt(t.basicAllowance);
  if (X <= gfb) return 0;
  if (X <= BigInt(t.zone2.upTo)) {
    const y = (X - gfb) * 100n; // (X − GFB) / 10,000 to six decimals, in millionths
    // ((y × a) + b) × y with a at 2 decimals → denominators 1e6 · 1e2 · 1e6
    return Number(((y * scaled(t.zone2.a, 2) + scaled(t.zone2.b, 0) * 100_000_000n) * y) / 100_000_000_000_000n);
  }
  if (X <= BigInt(t.zone3.upTo)) {
    const z = (X - BigInt(t.zone2.upTo)) * 100n;
    const poly = (z * scaled(t.zone3.a, 2) + scaled(t.zone3.b, 0) * 100_000_000n) * z;
    return Number((poly + scaled(t.zone3.c, 2) * 1_000_000_000_000n) / 100_000_000_000_000n);
  }
  const part = X <= BigInt(t.zone4.upTo) ? t.zone4 : t.zone5;
  // X × rate − deduct, rate at 4 decimals and deduct at 2 decimals, both over 1e4
  return Number((X * scaled(part.rate, 4) - scaled(part.deduct, 2) * 100n) / TEN_THOUSAND);
}

const ceilDiv = (a: number, b: number) => Math.ceil(a / b);
const floorRate = (cents: number, rate: number): number => Math.floor((cents * Math.round(rate * 1e6)) / 1e6);

export const de: Jurisdiction<DeParams> = {
  kind: "de",
  params: DeParams,
  employee(gross: Minor, rules: RulesFor<DeParams>) {
    const { tax: tx, contributions: c } = rules.params;
    const line = lineMaker(rules.source);
    const pensionBase = Math.min(gross, Math.round(c.ceilings.pensionUnemployment * 100)) as Minor;
    const healthBase = Math.min(gross, Math.round(c.ceilings.healthCare * 100)) as Minor;

    // --- Lohnsteuer (PAP): zvE = gross − allowances − Vorsorgepauschale ---
    const employeeAllowance = Math.min(Math.round(tx.employeeAllowance * 100), ceilDiv(gross, 100) * 100);
    const reduction = employeeAllowance + Math.round(tx.specialExpensesAllowance * 100);
    const pensionPart = floorRate(pensionBase, c.pension.employee);
    const healthCarePart = floorRate(healthBase, tx.provision.healthRate + c.health.additional / 2 + c.care.base / 2 + c.care.childlessSurcharge);
    let provision = ceilDiv(pensionPart + healthCarePart, 100); // whole euros, rounded up
    const unemploymentPart = floorRate(pensionBase, c.unemployment.employee);
    const minimum = ceilDiv(pensionPart + Math.min(unemploymentPart + healthCarePart, Math.round(tx.provision.unemploymentMinimumCap * 100)), 100);
    provision = Math.max(provision, minimum);
    const zveCents = gross - reduction - provision * 100;
    const zve = zveCents < 100 ? 0 : Math.floor(zveCents / 100);
    const incomeTaxEuros = tariff(zve, tx.tariff);

    // --- Solidaritaetszuschlag: 5.5 %, but at most 11.9 % of the excess over the exemption ---
    const exemption = tx.solidarity.exemption;
    const taxCents = incomeTaxEuros * 100;
    let soli = 0;
    if (incomeTaxEuros > exemption) {
      const full = floorRate(taxCents, tx.solidarity.rate);
      const sliding = floorRate(taxCents - exemption * 100, tx.solidarity.slidingRate);
      soli = Math.min(full, sliding);
    }

    // --- Contributions ---
    const health = c.health.general / 2 + c.health.additional / 2;
    const social = [
      line("de-pension", "Pension insurance", mulRate(pensionBase, c.pension.employee)),
      line("de-unemployment", "Unemployment insurance", mulRate(pensionBase, c.unemployment.employee)),
      line("de-health", "Health insurance (incl. average additional rate)", mulRate(healthBase, health)),
      line("de-care", "Long-term care insurance (incl. childless surcharge)", mulRate(healthBase, c.care.base / 2 + c.care.childlessSurcharge)),
    ];
    const employer = [
      line("de-pension-employer", "Pension insurance — employer", mulRate(pensionBase, c.pension.employer)),
      line("de-unemployment-employer", "Unemployment insurance — employer", mulRate(pensionBase, c.unemployment.employer)),
      line("de-health-employer", "Health insurance — employer (incl. average additional rate)", mulRate(healthBase, health)),
      line("de-care-employer", "Long-term care insurance — employer", mulRate(healthBase, c.care.base / 2)),
      line("de-insolvency-levy", "Insolvency-pay levy", mulRate(pensionBase, c.insolvencyLevy)),
    ];
    const notModelled: NotModelled[] = [
      { id: "de-accident-insurance", label: "Statutory accident insurance (Berufsgenossenschaft)", reason: "rate depends on the employer's hazard class and the BG's yearly levy; not a published single rate" },
      { id: "de-u1-u2", label: "Sick-pay and maternity levies (U1/U2)", reason: "rates are set per health fund and per employer; no single published rate" },
      { id: "de-church-tax", label: "Church tax", reason: "depends on the employee's religion and federal state; the scenario assumes none" },
    ];
    return {
      incomeTax: [line("de-income-tax", "German income tax (Lohnsteuer, class I)", (incomeTaxEuros * 100) as Minor), line("de-solidarity", "Solidarity surcharge", soli as Minor)],
      social,
      employer,
      notModelled,
    };
  },
};
