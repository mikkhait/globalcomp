import fc from "fast-check";
import { join } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { loadDataset, type Dataset } from "../../src/data/load";
import type { TaxRuleSet } from "../../src/data/schema";
import { compute } from "../../src/engine/compute";
import { convert, mulRate, toMinor, type Minor } from "../../src/engine/money";
import { registerJurisdiction } from "../../src/engine/registry";
import { ScenarioError, type Scenario } from "../../src/engine/types";

const PLN = 0.2455;
let ds: Dataset;

beforeAll(() => {
  ds = loadDataset(join(import.meta.dirname, "../fixtures/data-min"), { requireComplete: false });
  const source = { name: "test rules", asOf: "2026-01-01", verified: true };
  ds.rules.set("pl", [{ kind: "test-flat", effectiveFrom: "2026-01-01", location: "pl", source } as unknown as TaxRuleSet]);
  registerJurisdiction({
    kind: "test-flat" as TaxRuleSet["kind"],
    employee: (gross, rules) => ({
      incomeTax: [{ id: "incomeTax", label: "Income tax", amount: mulRate(gross, 0.1), source: rules.source }],
      social: [],
      employer: [{ id: "employer", label: "Employer contributions", amount: mulRate(gross, 0.2), source: rules.source }],
    }),
  });
});

const base: Scenario = { location: "pl", role: "engineer", level: "L4", model: "employee", date: "2026-12-05" };
const usdToPln = (major: number) => convert(toMinor(major), 1, PLN);
const overhead = convert((toMinor(850) * 12) as Minor, 1, PLN);

describe("compute", () => {
  it("prices the P50 band point in the location currency", () => {
    const r = compute(base, ds);
    const gross = usdToPln(45000);
    expect(r.currency).toBe("PLN");
    expect(r.gross).toBe(gross);
    expect(r.band.point).toBe("p50");
    expect(r.employee.net).toBe(gross - mulRate(gross, 0.1));
    expect(r.employer.overhead.amount).toBe(overhead);
    expect(r.employer.totalCost).toBe(gross + mulRate(gross, 0.2) + overhead);
    expect(r.employee.effectiveRate).toBeCloseTo(0.1, 6);
  });

  it("converts USD band money to PLN once and reports the FX used", () => {
    const r = compute(base, ds);
    expect(r.fxUsed.month).toBe("2026-12");
    expect(r.fxUsed.pairs["USD→PLN"]).toBeCloseTo(1 / PLN, 10);
  });

  it("uses a custom gross (band currency) over the band point", () => {
    const r = compute({ ...base, gross: 50000 }, ds);
    expect(r.gross).toBe(usdToPln(50000));
    expect(r.band.point).toBe("custom");
  });

  it("adds the bonus as a percentage of base pay", () => {
    const b = usdToPln(45000);
    expect(compute({ ...base, bonusPct: 10 }, ds).gross).toBe(b + mulRate(b, 0.1));
  });

  it("uses an overhead override when given", () => {
    const r = compute({ ...base, overheadMonthly: 1000 }, ds);
    expect(r.employer.overhead.amount).toBe(convert((toMinor(1000) * 12) as Minor, 1, PLN));
    expect(r.employer.overhead.source.verified).toBe(false);
  });

  it("records which rules were used", () => {
    expect(compute(base, ds).rulesUsed).toEqual([
      { location: "pl", kind: "test-flat", effectiveFrom: "2026-01-01", source: expect.objectContaining({ name: "test rules" }) },
    ]);
  });

  it.each([
    [{ gross: 0 }, "BAD_GROSS"],
    [{ gross: -1 }, "BAD_GROSS"],
    [{ gross: NaN }, "BAD_GROSS"],
    [{ gross: Infinity }, "BAD_GROSS"],
    [{ bonusPct: -1 }, "BAD_BONUS"],
    [{ bonusPct: 1001 }, "BAD_BONUS"],
    [{ bonusPct: NaN }, "BAD_BONUS"],
    [{ location: "xx" }, "UNKNOWN_LOCATION"],
    [{ location: "us-ca" }, "UNKNOWN_LOCATION"],
    [{ role: "ceo" }, "UNKNOWN_ROLE"],
    [{ role: "pm" }, "UNKNOWN_ROLE"],
    [{ level: "L9" }, "UNKNOWN_LEVEL"],
    [{ date: "2026-13-01" }, "BAD_DATE"],
    [{ date: "2025-06-01" }, "NO_RULES"],
    [{ overheadMonthly: -1 }, "BAD_OVERHEAD"],
    [{ overheadMonthly: NaN }, "BAD_OVERHEAD"],
    [{ gross: 0.001 }, "BAD_GROSS"],
    [{ bandPoint: "p90" }, "BAD_BAND_POINT"],
    [{ model: "contractor" }, "UNSUPPORTED_MODEL"],
  ])("rejects %o with %s", (patch, code) => {
    try {
      compute({ ...base, ...(patch as Partial<Scenario>) }, ds);
      expect.unreachable("should have thrown");
    } catch (e) {
      expect(e).toBeInstanceOf(ScenarioError);
      expect((e as ScenarioError).code).toBe(code);
    }
  });

  it("raises NO_JURISDICTION for a rule kind nobody registered", () => {
    const saved = ds.rules.get("pl")!;
    ds.rules.set("pl", [{ ...saved[0]!, kind: "nobody" } as unknown as TaxRuleSet]);
    try {
      expect(() => compute(base, ds)).toThrow(expect.objectContaining({ code: "NO_JURISDICTION" }));
    } finally {
      ds.rules.set("pl", saved);
    }
  });

  it("never returns net above gross or total cost below gross", () => {
    fc.assert(
      fc.property(fc.double({ min: 0.01, max: 5_000_000, noNaN: true }), fc.double({ min: 0, max: 1000, noNaN: true }), (gross, bonusPct) => {
        const r = compute({ ...base, gross, bonusPct }, ds);
        return r.employee.net <= r.gross && r.employer.totalCost >= r.gross;
      }),
    );
  });
});
