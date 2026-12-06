import { cpSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { z } from "zod";
import { DataError, loadDataset, type Dataset } from "../../src/data/load";
import { compute } from "../../src/engine/compute";
import { addMinor, mulRate } from "../../src/engine/money";
import { registerJurisdiction } from "../../src/engine/registry";
import { ScenarioError, type Scenario } from "../../src/engine/types";

const FIXTURE = join(import.meta.dirname, "../fixtures/data-components");
let ds: Dataset;
let seenSize: string | undefined;

beforeAll(() => {
  registerJurisdiction({
    kind: "fixture-fed",
    params: z.object({ rate: z.number() }),
    employee: (gross, rules, _ctx) => ({
      incomeTax: [{ id: "fedTax", label: "Fed tax", amount: mulRate(gross, rules.params.rate), source: rules.source }],
      social: [],
      employer: [],
      taxable: gross,
    }),
  });
  registerJurisdiction({
    kind: "fixture-state",
    params: z.object({ share: z.number() }),
    employee: (_gross, rules, ctx) => {
      seenSize = ctx.employerSize;
      const fed = addMinor(...ctx.prior.incomeTax.map((l) => l.amount));
      return {
        incomeTax: [{ id: "stateSurtax", label: "State surtax", amount: mulRate(fed, rules.params.share), source: rules.source }],
        social: [],
        employer: [],
        notModelled: [{ id: "fixture-ui", label: "Fixture UI", reason: "no published rate" }],
      };
    },
  });
  ds = loadDataset(FIXTURE, { requireComplete: false });
});

const base: Scenario = { location: "pl", role: "engineer", level: "L4", model: "employee", date: "2026-06-01" };

describe("tax components", () => {
  it("runs components in order and lets later ones read earlier lines", () => {
    const r = compute(base, ds);
    const fed = r.employee.incomeTax.find((l) => l.id === "fedTax")!.amount;
    const surtax = r.employee.incomeTax.find((l) => l.id === "stateSurtax")!.amount;
    expect(fed).toBe(mulRate(r.gross, 0.1));
    expect(surtax).toBe(mulRate(fed, 0.1));
    expect(r.notModelled).toEqual([{ id: "fixture-ui", label: "Fixture UI", reason: "no published rate" }]);
  });

  it("selects each component's rules independently and flags stale ones", () => {
    const r = compute({ ...base, date: "2027-03-01" }, ds);
    expect(r.rulesUsed.map((u) => [u.component, u.effectiveFrom])).toEqual([
      ["fixture-fed", "2027-01-01"],
      ["fixture-state", "2026-01-01"],
    ]);
    expect(r.stale).toEqual([{ component: "fixture-state", effectiveFrom: "2026-01-01", expectedNextFrom: "2027-01-01" }]);
    expect(compute(base, ds).stale).toEqual([]);
  });

  it("passes the employer size to every component, default established", () => {
    compute(base, ds);
    expect(seenSize).toBe("established");
    compute({ ...base, employerSize: "small" }, ds);
    expect(seenSize).toBe("small");
  });

  it("rejects an unknown employer size", () => {
    expect(() => compute({ ...base, employerSize: "huge" as any }, ds)).toThrow(
      expect.objectContaining({ code: "BAD_EMPLOYER_SIZE" }),
    );
  });

  it("raises NO_RULES when a component has nothing in force", () => {
    expect(() => compute({ ...base, date: "2025-06-01" }, ds)).toThrow(ScenarioError);
  });

  it("fails at load time when a location references an unknown component", () => {
    const dir = mkdtempSync(join(tmpdir(), "gc-comp-"));
    cpSync(FIXTURE, dir, { recursive: true });
    const p = join(dir, "locations/pl.yaml");
    writeFileSync(p, readFileSync(p, "utf8").replace("fixture-state]", "nope]"));
    expect(() => loadDataset(dir, { requireComplete: false })).toThrow(DataError);
    expect(() => loadDataset(dir, { requireComplete: false })).toThrow(/nope/);
  });
});
