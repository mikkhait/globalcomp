/** Plan 2a Task 12: six locations run real tax components; none touches legacy-flat. */
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { compute, loadDataset } from "../../src/engine/index";

const ds = loadDataset(join(import.meta.dirname, "../../data"));

const CHAINS: Record<string, string[]> = {
  "us-ca": ["us-federal", "us-ca"],
  "us-ny": ["us-federal", "us-ny"],
  "us-tx": ["us-federal", "us-tx"],
  "us-wa": ["us-federal", "us-wa"],
  "ca-bc": ["ca-federal", "ca-bc"],
  uk: ["uk"],
};

describe("switched locations", () => {
  for (const [location, chain] of Object.entries(CHAINS)) {
    it(`${location} runs ${chain.join(" + ")} with no legacy-flat rules`, () => {
      expect(ds.locations.get(location as any)!.taxComponents).toEqual(chain);
      expect(ds.rules.has(location as any)).toBe(false);
      const r = compute({ location: location as any, role: "engineer", level: "L4", model: "employee", date: "2026-12-05" }, ds);
      expect(r.rulesUsed.map((u) => u.component)).toEqual(chain);
      expect(r.rulesUsed.some((u) => u.kind === "legacy-flat")).toBe(false);
      expect(r.employee.net).toBeLessThan(r.gross);
      expect(r.employer.totalCost).toBeGreaterThan(r.gross);
    });
  }

  it("New York rules are marked unverified (NYC uses the 2025 schedule; UI rate unverified)", () => {
    for (const rs of ds.componentRules.get("us-ny")!) expect(rs.source.verified, rs.effectiveFrom).toBe(false);
    const r = compute({ location: "us-ny", role: "engineer", level: "L4", model: "employee", date: "2026-12-05" }, ds);
    expect(r.employee.incomeTax.find((l) => l.id === "nyc-income-tax")!.source.verified).toBe(false);
  });

  for (const [location, id] of [["us-ca", "ca-workers-comp"], ["us-ny", "ny-workers-comp"], ["us-tx", "tx-workers-comp"]] as const) {
    it(`${location} lists workers' comp as not modelled`, () => {
      const r = compute({ location, role: "engineer", level: "L4", model: "employee", date: "2026-12-05" }, ds);
      expect(r.notModelled.map((n) => n.id)).toContain(id);
    });
  }

  it("a 2027 California scenario flags the stale CA rules end to end", () => {
    const r = compute({ location: "us-ca", role: "engineer", level: "L4", model: "employee", date: "2027-03-01" }, ds);
    expect(r.stale.map((x) => x.component)).toEqual(["us-ca"]);
  });
});
