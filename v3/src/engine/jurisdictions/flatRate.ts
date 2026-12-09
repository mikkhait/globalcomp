/**
 * Flat-rate model: every deduction is gross × rate, and total employee
 * deductions are capped at 95%. Used by the locations that have no itemised
 * tax components (see `taxComponents` in the location files).
 */
import type { FlatRateRules } from "../../data/schema";
import { mulRate, type Minor } from "../money";
import type { Jurisdiction, Line } from "../types";

const MAX_EMPLOYEE_RATE = 0.95;

export const flatRate: Jurisdiction = {
  kind: "flat-rate",
  employee(gross: Minor, rules: any) {
    const r = rules as FlatRateRules;
    const { incomeTax, socialSecurity, other } = r.employee;
    const total = incomeTax + socialSecurity + other;
    const scale = total > MAX_EMPLOYEE_RATE ? MAX_EMPLOYEE_RATE / total : 1;
    const line = (id: string, label: string, rate: number): Line => ({
      id,
      label,
      amount: mulRate(gross, rate),
      source: r.source,
    });
    const { employerTax, workersComp, otherFees } = r.employer;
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
