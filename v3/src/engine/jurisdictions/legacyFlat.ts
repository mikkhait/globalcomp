/**
 * v2.11.0's flat-rate model, reproduced exactly (js/utils/calculationUtils.js):
 * every deduction is gross × rate, total employee deductions capped at 95%.
 * Every location starts here; Plan 2 replaces each with real rules.
 */
import type { LegacyFlatRules } from "../../data/schema";
import { mulRate, type Minor } from "../money";
import type { Jurisdiction, Line } from "../types";

const MAX_EMPLOYEE_RATE = 0.95;

export const legacyFlat: Jurisdiction<LegacyFlatRules> = {
  kind: "legacy-flat",
  employee(gross: Minor, rules: LegacyFlatRules) {
    const { incomeTax, socialSecurity, other } = rules.employee;
    const total = incomeTax + socialSecurity + other;
    const scale = total > MAX_EMPLOYEE_RATE ? MAX_EMPLOYEE_RATE / total : 1;
    const line = (id: string, label: string, rate: number): Line => ({
      id,
      label,
      amount: mulRate(gross, rate),
      source: rules.source,
    });
    const { employerTax, workersComp, otherFees } = rules.employer;
    return {
      incomeTax: [line("incomeTax", "Income tax (flat estimate)", incomeTax * scale)],
      social: [
        line("socialSecurity", "Social security (flat estimate)", socialSecurity * scale),
        line("other", "Other employee taxes (flat estimate)", other * scale),
      ],
      employer: [
        line("employerTax", "Employer payroll taxes (flat estimate)", employerTax),
        line("workersComp", "Workers' compensation / accident insurance", workersComp),
        line("otherFees", "Other employer fees", otherFees),
      ],
    };
  },
};
