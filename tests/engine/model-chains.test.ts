/**
 * Poland and Ukraine carry two tax chains at once: the employee chain (`taxComponents`) and the
 * contractor chains (`models`). PR #21 added the contractor side while the tax stack added the
 * employee side to the same two location files, so these tests pin that both survive together:
 * dropping either one would silently route a scenario to the wrong rules.
 */
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { loadDataset } from "../../src/data/load";
import { compute } from "../../src/engine/compute";
import "../../src/engine/index";

const ds = loadDataset(join(import.meta.dirname, "../../data"));
const D = "2026-06-01";
const base = { role: "engineer", level: "L4", date: D } as const;

describe("employee and contractor chains coexist per location", () => {
  it("Poland: the employee model runs the pl chain, b2b runs pl-b2b", () => {
    const emp = compute({ ...base, location: "pl", model: "employee" }, ds);
    const b2b = compute({ ...base, location: "pl", model: "b2b" }, ds);
    expect(emp.rulesUsed.map((u) => u.component)).toEqual(["pl"]);
    expect(b2b.rulesUsed.map((u) => u.component)).toEqual(["pl-b2b"]);
    expect(emp.rulesUsed.some((u) => u.kind === "flat-rate")).toBe(false);
    expect(b2b.rulesUsed.some((u) => u.kind === "flat-rate")).toBe(false);
  });

  it("Ukraine: the employee model runs the ua chain, fop runs ua-fop", () => {
    const emp = compute({ ...base, location: "ua", model: "employee" }, ds);
    const fop = compute({ ...base, location: "ua", model: "fop" }, ds);
    expect(emp.rulesUsed.map((u) => u.component)).toEqual(["ua"]);
    expect(fop.rulesUsed.map((u) => u.component)).toEqual(["ua-fop"]);
    expect(emp.rulesUsed.some((u) => u.kind === "flat-rate")).toBe(false);
    expect(fop.rulesUsed.some((u) => u.kind === "flat-rate")).toBe(false);
  });

  it("the employee model keeps employer lines and overhead; a contractor model has neither", () => {
    const emp = compute({ ...base, location: "pl", model: "employee" }, ds);
    const b2b = compute({ ...base, location: "pl", model: "b2b" }, ds);
    expect(emp.employer.contributions.length).toBeGreaterThan(0);
    expect(emp.employer.overhead.amount).toBeGreaterThan(0);
    expect(b2b.employer.contributions).toEqual([]);
    expect(b2b.employer.overhead.amount).toBe(0);
    expect(b2b.employer.totalCost).toBe(b2b.gross);
  });
});
