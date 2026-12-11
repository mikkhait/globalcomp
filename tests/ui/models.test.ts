import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { LOCATION_IDS, type LocationId } from "../../src/data/ids";
import { loadDataset } from "../../src/data/load";
import { applyPatch, modelsFor, resultCopy } from "../../src/ui/models";
import type { UiState } from "../../src/ui/url";

// The real dataset, so the test fails if a location's `models:` block and the control disagree.
const ds = loadDataset(join(import.meta.dirname, "../../data"));
const modelsOf = (id: LocationId) => modelsFor(ds.locations.get(id));

const start: UiState = { screen: "role", role: "engineer", level: "L4", location: "pl", bandPoint: "p50", model: "employee" };

describe("modelsFor: which models a location offers", () => {
  it("offers employee then b2b in Poland and employee then fop in Ukraine", () => {
    expect(modelsOf("pl")).toEqual(["employee", "b2b"]);
    expect(modelsOf("ua")).toEqual(["employee", "fop"]);
  });

  it("offers employee only everywhere else, so the control has nothing to show", () => {
    for (const id of LOCATION_IDS.filter((l) => l !== "pl" && l !== "ua")) {
      expect(modelsOf(id), id).toEqual(["employee"]);
    }
  });

  it("offers employee only when the location is not known yet", () => {
    expect(modelsFor(undefined)).toEqual(["employee"]);
  });
});

describe("applyPatch: scenario state changes", () => {
  const apply = (s: UiState, p: Partial<UiState>) => applyPatch(s, p, ds.locations);

  it("defaults to employee when no model was chosen", () => {
    const { model: _m, ...noModel } = start;
    expect(apply(noModel, {}).model).toBe("employee");
  });

  it("accepts a model the location lists", () => {
    expect(apply(start, { model: "b2b" }).model).toBe("b2b");
    expect(apply({ ...start, location: "ua" }, { model: "fop" }).model).toBe("fop");
  });

  it("refuses a model the location does not list, rather than erroring", () => {
    expect(apply(start, { model: "fop" }).model).toBe("employee");
    expect(apply({ ...start, location: "de" }, { model: "b2b" }).model).toBe("employee");
  });

  it("keeps the model when other fields change", () => {
    const b2b = apply(start, { model: "b2b" });
    expect(apply(b2b, { level: "L5", bandPoint: "p75" }).model).toBe("b2b");
  });

  it("resets b2b to employee when the location changes to one without it", () => {
    const b2b = apply(start, { model: "b2b" });
    expect(apply(b2b, { location: "de" }).model).toBe("employee");
    expect(apply(b2b, { location: "ua" }).model).toBe("employee"); // Ukraine lists fop, not b2b
  });

  it("resets fop to employee when the location changes to Poland", () => {
    const fop = apply({ ...start, location: "ua" }, { model: "fop" });
    expect(apply(fop, { location: "pl" }).model).toBe("employee");
  });

  it("keeps the model when the location changes to another that lists it", () => {
    const b2b = apply(start, { model: "b2b" });
    expect(apply(b2b, { location: "pl" }).model).toBe("b2b");
  });

  it("falls back to employee for a stale or unknown stored model", () => {
    expect(apply({ ...start, model: "contractor" as never }, {}).model).toBe("employee");
  });

  it("falls back to employee when no location is picked", () => {
    const { location: _l, ...noLocation } = start;
    expect(apply({ ...noLocation, model: "b2b" }, {}).model).toBe("employee");
  });
});

describe("resultCopy: labels must not imply the employee model for a contractor", () => {
  it("keeps the established wording for employee", () => {
    const c = resultCopy("employee");
    expect(c.heroLabel).toBe("Annual cost to the company");
    expect(c.takeHomeLabel).toBe("Take-home");
    expect(c.taxTitle).toBe("Employee");
    expect(c.companyTitle).toBe("Employer");
    expect(c.assumptionsTitle).toBeUndefined();
  });

  it.each(["b2b", "fop"] as const)("%s: invoice is the whole cost and take-home is the contractor's own net", (m) => {
    const c = resultCopy(m);
    expect(c.heroLabel).toMatch(/invoice/i);
    expect(c.heroLabel).toMatch(/whole cost/i);
    expect(c.takeHomeLabel).toMatch(/contractor/i);
    expect(c.takeHomeLabel).not.toBe("Take-home");
    expect(c.taxTitle).toMatch(/contractor/i);
    expect(c.taxTitle).not.toBe("Employee");
    expect(c.companyTitle).not.toBe("Employer");
    expect(c.assumptionsTitle).toBeDefined();
  });
});
