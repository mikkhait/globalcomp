/** Locations on real tax components (Plan 2a: US/CA-BC/UK; then DE, PL, LT, SK, ES, UA): none touches flat-rate. */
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
  de: ["de"],
  pl: ["pl"],
  lt: ["lt"],
  sk: ["sk"],
  es: ["es"],
  ua: ["ua"],
};

describe("switched locations", () => {
  for (const [location, chain] of Object.entries(CHAINS)) {
    it(`${location} runs ${chain.join(" + ")} with no flat-rate rules`, () => {
      expect(ds.locations.get(location as any)!.taxComponents).toEqual(chain);
      expect(ds.rules.has(location as any)).toBe(false);
      const r = compute({ location: location as any, role: "engineer", level: "L4", model: "employee", date: "2026-12-05" }, ds);
      expect(r.rulesUsed.map((u) => u.component)).toEqual(chain);
      expect(r.rulesUsed.some((u) => u.kind === "flat-rate")).toBe(false);
      expect(r.employee.net).toBeLessThan(r.gross);
      expect(r.employer.totalCost).toBeGreaterThan(r.gross);
    });
  }

  it("a 2027 California scenario flags the stale CA rules end to end", () => {
    const r = compute({ location: "us-ca", role: "engineer", level: "L4", model: "employee", date: "2027-03-01" }, ds);
    expect(r.stale.map((x) => x.component)).toEqual(["us-ca"]);
  });
});
