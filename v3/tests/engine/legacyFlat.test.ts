import { describe, expect, it } from "vitest";
import type { LegacyFlatRules } from "../../src/data/schema";
import { legacyFlat } from "../../src/engine/jurisdictions/legacyFlat";
import { addMinor, toMinor } from "../../src/engine/money";
import type { JurisdictionContext } from "../../src/engine/types";

const ctx: JurisdictionContext = { date: "2026-12-05", employerSize: "established", prior: { incomeTax: [], social: [], employer: [] } };

const source = { name: "t", asOf: "2026-01-01", verified: false };
const rules = (employee: LegacyFlatRules["employee"]): LegacyFlatRules => ({
  kind: "legacy-flat",
  location: "pl",
  effectiveFrom: "2000-01-01",
  employee,
  employer: { employerTax: 0.1, workersComp: 0.02, otherFees: 0.03 },
  source,
});

describe("legacyFlat", () => {
  it("emits one line per v2 rate with the rule set's source", () => {
    const lines = legacyFlat.employee(toMinor(100000), rules({ incomeTax: 0.2, socialSecurity: 0.1, other: 0.05 }) as any, ctx);
    expect(lines.incomeTax.map((l) => [l.id, l.amount])).toEqual([["incomeTax", toMinor(20000)]]);
    expect(lines.social.map((l) => [l.id, l.amount])).toEqual([
      ["socialSecurity", toMinor(10000)],
      ["other", toMinor(5000)],
    ]);
    expect(lines.employer.map((l) => [l.id, l.amount])).toEqual([
      ["employerTax", toMinor(10000)],
      ["workersComp", toMinor(2000)],
      ["otherFees", toMinor(3000)],
    ]);
    expect(lines.employer[0]!.source).toBe(source);
  });

  it("caps total employee deductions at 95% like v2", () => {
    const gross = toMinor(100000);
    const lines = legacyFlat.employee(gross, rules({ incomeTax: 0.6, socialSecurity: 0.4, other: 0.2 }) as any, ctx);
    const deducted = addMinor(...lines.incomeTax.map((l) => l.amount), ...lines.social.map((l) => l.amount));
    expect(deducted).toBe(toMinor(95000));
  });
});
