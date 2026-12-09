/** Employment models through compute(): PL b2b, UA fop, and the combinations that must be refused. */
import { join } from "node:path";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { loadDataset } from "../../src/data/load";
import { compute } from "../../src/engine/compute";
import "../../src/engine/index";
import { toMinor } from "../../src/engine/money";
import { ScenarioError, type Scenario } from "../../src/engine/types";

const ds = loadDataset(join(import.meta.dirname, "../../data"));
const pl: Scenario = { location: "pl", role: "engineer", level: "L4", model: "b2b", date: "2026-06-01" };
const ua: Scenario = { location: "ua", role: "engineer", level: "L4", model: "fop", date: "2026-06-01" };

const code = (s: Scenario) => {
  try {
    compute(s, ds);
  } catch (e) {
    if (e instanceof ScenarioError) return e.code;
    throw e;
  }
  return "no error";
};

describe("pl b2b via compute()", () => {
  const r = compute(pl, ds); // L4 P50 is PLN 216,300 in the band data

  it("takes the invoice as the company's whole cost: no employer lines, no overhead", () => {
    expect(r.gross).toBe(toMinor(216300));
    expect(r.employer.contributions).toEqual([]);
    expect(r.employer.overhead.amount).toBe(0);
    expect(r.employer.overhead.id).toBe("overhead"); // still a line the UI can render, labelled as an assumption
    expect(r.employer.overhead.source.verified).toBe(false);
    expect(r.employer.totalCost).toBe(r.gross);
  });

  it("matches the golden take-home for PLN 216,300", () => {
    expect(r.employee.net).toBe(toMinor(150087.33));
    expect(r.employee.effectiveRate).toBeCloseTo(1 - 150087.33 / 216300, 6);
  });

  it("reports the model and the contractor rule set it used", () => {
    expect(r.model).toBe("b2b");
    expect(r.rulesUsed).toEqual([expect.objectContaining({ location: "pl", component: "pl-b2b", effectiveFrom: "2026-01-01" })]);
  });

  it("surfaces the assumptions as notModelled", () => {
    expect(r.notModelled.map((n) => n.id)).toContain("pl-b2b-business-expenses");
  });

  it("adds a bonus to the invoice and taxes it as income", () => {
    const b = compute({ ...pl, bonusPct: 10 }, ds);
    expect(b.gross).toBe(toMinor(237930));
    expect(b.employee.net).toBe(toMinor(166749.46));
    expect(b.employer.totalCost).toBe(b.gross);
  });

  it("leaves the employee model untouched", () => {
    const e = compute({ ...pl, model: "employee" }, ds);
    expect(e.model).toBe("employee");
    expect(e.employer.contributions.length).toBeGreaterThan(0);
    expect(e.employer.overhead.amount).toBeGreaterThan(0);
  });
});

describe("ua fop via compute()", () => {
  const r = compute({ ...ua, gross: 50000 }, ds); // USD 50,000 -> UAH at the December FX snapshot

  it("takes the invoice as the company's whole cost", () => {
    expect(r.currency).toBe("UAH");
    expect(r.model).toBe("fop");
    expect(r.employer.totalCost).toBe(r.gross);
    expect(r.employer.overhead.amount).toBe(0);
  });

  it("net = revenue − 5% − 1% − 12 × ESV minimum", () => {
    const expected = r.gross - Math.round(r.gross * 0.05) - Math.round(r.gross * 0.01) - toMinor(22828.08);
    expect(Math.abs(r.employee.net - expected)).toBeLessThanOrEqual(1);
  });

  it("refuses revenue above the group-3 limit instead of computing a wrong number", () => {
    expect(code({ ...ua, gross: 400000 })).toBe("MODEL_NOT_APPLICABLE"); // 400k USD ≈ 18M UAH, limit 10.09M
  });
});

describe("model availability", () => {
  it.each([
    ["b2b outside Poland", { ...pl, location: "ua" as const }],
    ["fop outside Ukraine", { ...ua, location: "pl" as const }],
    ["b2b in a US state", { ...pl, location: "us-ca" as const }],
    ["generic contractor (cost-only, not built)", { ...pl, model: "contractor" as never }],
    ["an unknown model", { ...pl, model: "freelancer" as never }],
  ])("%s is UNSUPPORTED_MODEL", (_name, s) => {
    expect(code(s)).toBe("UNSUPPORTED_MODEL");
  });
});

describe("contractor properties", () => {
  const sweep = (s: Scenario, max: number) =>
    fc.assert(
      fc.property(fc.double({ min: 40_000, max, noNaN: true }), (gross) => {
        const a = compute({ ...s, gross }, ds);
        const b = compute({ ...s, gross: gross + 50 }, ds);
        return a.employee.net <= a.gross && a.employer.totalCost === a.gross && b.employee.net >= a.employee.net;
      }),
    );
  // PL band currency is PLN; UA's is USD (the UAH revenue limit is ≈ USD 224k at the December FX).
  it("pl b2b: net never exceeds the invoice, cost equals the invoice, and more invoice never means less take-home", () => sweep(pl, 2_000_000));
  it("ua fop: same", () => sweep(ua, 220_000));
});
