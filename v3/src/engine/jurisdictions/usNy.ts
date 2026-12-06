/**
 * New York State (single) + New York City resident income tax, NY tax-benefit recapture,
 * Paid Family Leave, SDI, employer UI and MCTMT.
 * Schedules use the statutory "base + rate × excess over" form, which carries NY's rounded dollar bases.
 */
import { z } from "zod";
import { mulRate, toMinor, type Minor } from "../money";
import type { Jurisdiction, RulesFor } from "../types";
import { capped, CappedRate, lineMaker, workersCompNotModelled } from "./usStates";

const Schedule = z
  .array(z.object({ over: z.number().nonnegative(), base: z.number().nonnegative(), rate: z.number().min(0).max(1) }))
  .min(1)
  .refine((rows) => rows[0]!.over === 0 && rows.every((r, i) => i === 0 || r.over > rows[i - 1]!.over), "rows must start at 0 and increase");

const MaxedRate = z.object({ rate: z.number().min(0).max(1), maxContribution: z.number().positive() });

export const UsNyParams = z.object({
  standardDeduction: z.number().nonnegative(),
  nysSchedule: Schedule,
  recapture: z.object({
    agiThreshold: z.number(),
    phaseIn: z.number().positive(),
    lowTaxableLimit: z.number(),
    lowRate: z.number(),
    topAgi: z.number(),
    topRate: z.number(),
    rows: z
      .array(z.object({ over: z.number(), notOver: z.number(), base: z.number(), incremental: z.number(), applicableFrom: z.number() }))
      .min(1),
  }),
  nycSchedule: Schedule,
  pfl: MaxedRate,
  sdi: MaxedRate,
  ui: CappedRate,
  mctmt: z.object({ established: z.number().min(0).max(1), small: z.number().min(0).max(1) }),
});
export type UsNyParams = z.infer<typeof UsNyParams>;

/** base + rate × (taxable − over) for the highest row whose `over` < taxable. */
export function scheduleTax(taxable: Minor, rows: { over: number; base: number; rate: number }[]): Minor {
  let row = rows[0]!;
  for (const r of rows) if (taxable > toMinor(r.over)) row = r;
  return (toMinor(row.base) + mulRate((taxable - toMinor(row.over)) as Minor, row.rate)) as Minor;
}

function recapture(agi: Minor, taxable: Minor, tableTax: Minor, rc: UsNyParams["recapture"]): Minor {
  if (agi <= toMinor(rc.agiThreshold)) return 0 as Minor;
  if (agi > toMinor(rc.topAgi)) return Math.max(0, mulRate(taxable, rc.topRate) - tableTax) as Minor;
  const fraction = (applicable: number) => Math.min(rc.phaseIn, Math.max(0, applicable)) / rc.phaseIn;
  const agiMajor = agi / 100;
  if (taxable < toMinor(rc.lowTaxableLimit)) {
    return Math.max(0, mulRate((mulRate(taxable, rc.lowRate) - tableTax) as Minor, fraction(agiMajor - rc.agiThreshold))) as Minor;
  }
  const row = rc.rows.find((r) => taxable > toMinor(r.over) && taxable <= toMinor(r.notOver)) ?? rc.rows.at(-1)!;
  return (toMinor(row.base) + toMinor(row.incremental * fraction(agiMajor - row.applicableFrom))) as Minor;
}

export const usNy: Jurisdiction<UsNyParams> = {
  kind: "us-ny",
  params: UsNyParams,
  employee(gross: Minor, rules: RulesFor<UsNyParams>, ctx) {
    const p = rules.params;
    const line = lineMaker(rules.source);
    const taxable = Math.max(0, gross - toMinor(p.standardDeduction)) as Minor;
    const nys = scheduleTax(taxable, p.nysSchedule);
    const rec = recapture(gross, taxable, nys, p.recapture);
    const nyc = scheduleTax(taxable, p.nycSchedule);
    const incomeTax = [line("ny-income-tax", "New York State income tax", nys)];
    if (rec > 0) incomeTax.push(line("ny-recapture", "NY tax-benefit recapture (NYAGI > $107,650)", rec));
    incomeTax.push(line("nyc-income-tax", "New York City resident income tax", nyc));
    const maxed = (m: { rate: number; maxContribution: number }) => Math.min(mulRate(gross, m.rate), toMinor(m.maxContribution)) as Minor;
    const mctmtRate = ctx.employerSize === "small" ? p.mctmt.small : p.mctmt.established;
    return {
      incomeTax,
      social: [line("ny-pfl", "NY Paid Family Leave", maxed(p.pfl)), line("ny-sdi", "NY disability (SDI)", maxed(p.sdi))],
      employer: [
        line("ny-ui", "NY unemployment insurance (new-employer normal rate)", capped(gross, p.ui)),
        line("ny-mctmt", "Metropolitan Commuter Transportation Mobility Tax (NYC)", mulRate(gross, mctmtRate)),
      ],
      notModelled: [workersCompNotModelled("ny-workers-comp", "New York", "bought from private insurers or the NYSIF; no published state rate")],
    };
  },
};
