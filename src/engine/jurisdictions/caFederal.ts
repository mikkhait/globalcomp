/**
 * Canada federal (outside Quebec), single resident, annual liability:
 * income tax with non-refundable credits, CPP (base + first additional), CPP2, EI; employer CPP/CPP2/EI.
 * Enhanced CPP (first additional + CPP2) is a deduction from income; base CPP and EI are credits.
 */
import { z } from "zod";
import { mulRate, toMinor, type Minor } from "../money";
import { applyBrackets } from "../primitives";
import { band, bracketsFromYaml, taper } from "../taxlib";
import type { Jurisdiction, RulesFor } from "../types";
import { BracketsYaml } from "./usFederal";
import { lineMaker } from "./usStates";

export const CaFederalParams = z.object({
  brackets: BracketsYaml,
  creditRate: z.number().min(0).max(1),
  bpa: z.object({ max: z.number(), min: z.number(), taperStart: z.number(), taperEnd: z.number() }),
  canadaEmploymentAmount: z.number().nonnegative(),
  cpp: z.object({ baseRate: z.number(), firstAdditionalRate: z.number(), ympe: z.number(), basicExemption: z.number() }),
  cpp2: z.object({ rate: z.number(), yampe: z.number() }),
  ei: z.object({ rate: z.number(), maxInsurable: z.number(), employerMultiplier: z.number() }),
});
export type CaFederalParams = z.infer<typeof CaFederalParams>;

export const caFederal: Jurisdiction<CaFederalParams> = {
  kind: "ca-federal",
  params: CaFederalParams,
  employee(gross: Minor, rules: RulesFor<CaFederalParams>) {
    const p = rules.params;
    const line = lineMaker(rules.source);
    const ympe = toMinor(p.cpp.ympe);
    const pensionable = Math.max(0, Math.min(gross, ympe) - toMinor(p.cpp.basicExemption)) as Minor;
    const cppBase = mulRate(pensionable, p.cpp.baseRate);
    const cppAdd = mulRate(pensionable, p.cpp.firstAdditionalRate);
    const cpp2 = band(gross, ympe, toMinor(p.cpp2.yampe), p.cpp2.rate);
    const ei = mulRate(Math.min(gross, toMinor(p.ei.maxInsurable)) as Minor, p.ei.rate);

    const taxable = Math.max(0, gross - cppAdd - cpp2) as Minor;
    const bpa = taper(toMinor(p.bpa.max), taxable, toMinor(p.bpa.taperStart), toMinor(p.bpa.taperEnd), toMinor(p.bpa.min));
    const cea = Math.min(gross, toMinor(p.canadaEmploymentAmount));
    const credits = mulRate((bpa + cea + cppBase + ei) as Minor, p.creditRate);
    const tax = Math.max(0, applyBrackets(taxable, bracketsFromYaml(p.brackets)) - credits) as Minor;

    const social = [line("cpp-base", "CPP — base", cppBase), line("cpp-first-additional", "CPP — first additional (enhanced)", cppAdd)];
    if (cpp2 > 0) social.push(line("cpp2", "CPP2 — second additional", cpp2));
    social.push(line("ei", "Employment Insurance", ei));
    const employer = [line("cpp-employer", "CPP — employer", (cppBase + cppAdd) as Minor)];
    if (cpp2 > 0) employer.push(line("cpp2-employer", "CPP2 — employer", cpp2));
    employer.push(line("ei-employer", "Employment Insurance — employer (1.4×)", mulRate(ei, p.ei.employerMultiplier)));
    return {
      taxable,
      incomeTax: [line("ca-federal-tax", "Canada federal income tax", tax)],
      social,
      employer,
    };
  },
};
