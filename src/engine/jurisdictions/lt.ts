/**
 * Lithuania, annual, employee on an indefinite contract, resident, single, no pillar II enrolment, accident group I.
 *
 * GPM: 20 % / 25 % / 32 % bands at 36 and 60 VDU, minus 20 % of the annual non-taxable amount (MNPD), which is
 * 8,964 up to 12 x MMA and then falls by 0.49 per euro until it reaches zero (GPMI art. 6 and 20; the VMI annual
 * calculator reproduces this). Social insurance: employee VSD stops at the 60-VDU ceiling, PSD does not; on the
 * employer side unemployment and accident insurance stop at the ceiling, the Guarantee Fund and the Long-term
 * employment benefit fund are charged on the whole wage (Sodra).
 */
import { z } from "zod";
import { mulRate, toMinor, type Minor } from "../money";
import { applyBrackets } from "../primitives";
import { bracketsFromYaml } from "../taxlib";
import type { Jurisdiction, RulesFor } from "../types";
import { BracketsYaml } from "./usFederal";
import { lineMaker } from "./usStates";

const Rate = z.number().min(0).max(1);

export const LtParams = z.object({
  /** GPM bands on annual income (36 and 60 VDU in euro). */
  brackets: BracketsYaml,
  /** MNPD: `max` up to `threshold` (12 x MMA), then reduced by `slope` per euro. */
  nonTaxableAmount: z.object({ max: z.number().positive(), threshold: z.number().positive(), slope: z.number().positive(), creditRate: Rate }),
  /** 60 x VDU: annual ceiling for the social insurance contributions. */
  ceiling: z.number().positive(),
  employee: z.object({ vsd: Rate, psd: Rate }),
  employer: z.object({ unemployment: Rate, accident: Rate, guaranteeFund: Rate, ltdf: Rate }),
});
export type LtParams = z.infer<typeof LtParams>;

export const lt: Jurisdiction<LtParams> = {
  kind: "lt",
  params: LtParams,
  employee(gross: Minor, rules: RulesFor<LtParams>) {
    const p = rules.params;
    const line = lineMaker(rules.source);
    const capped = Math.min(gross, toMinor(p.ceiling)) as Minor;

    const n = p.nonTaxableAmount;
    const over = Math.max(0, gross - toMinor(n.threshold));
    const mnpd = Math.max(0, toMinor(n.max) - mulRate(over as Minor, n.slope));
    const gpm = Math.max(0, applyBrackets(gross, bracketsFromYaml(p.brackets)) - mulRate(mnpd as Minor, n.creditRate)) as Minor;

    return {
      incomeTax: [line("lt-income-tax", "Lithuanian income tax (GPM)", gpm)],
      social: [
        line("lt-vsd", "State social insurance (VSD: pension, sickness, maternity)", mulRate(capped, p.employee.vsd)),
        line("lt-psd", "Health insurance (PSD)", mulRate(gross, p.employee.psd)),
      ],
      employer: [
        line("lt-unemployment-employer", "Unemployment insurance — employer", mulRate(capped, p.employer.unemployment)),
        line("lt-accident-employer", "Accident and occupational-disease insurance — employer", mulRate(capped, p.employer.accident)),
        line("lt-guarantee-fund", "Guarantee Fund", mulRate(gross, p.employer.guaranteeFund)),
        line("lt-ltdf", "Long-term employment benefit fund", mulRate(gross, p.employer.ltdf)),
      ],
    };
  },
};
