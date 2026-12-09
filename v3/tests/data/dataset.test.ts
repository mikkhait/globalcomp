/**
 * Facts about the shipped dataset that no single schema rule can express.
 */
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { LOCATION_IDS } from "../../src/data/ids";
import { loadDataset } from "../../src/data/load";

const ds = loadDataset(join(import.meta.dirname, "../../data"));

describe("dataset", () => {
  it("has flat-rate tax rules for exactly the locations without tax components", () => {
    const withoutComponents = LOCATION_IDS.filter((id) => !ds.locations.get(id)!.taxComponents).sort();
    expect([...ds.rules.keys()].sort()).toEqual(withoutComponents);
    for (const list of ds.rules.values()) for (const r of list) expect(r.kind).toBe("flat-rate");
  });

  it("keeps Ukrainian bands in USD while taxes are in UAH", () => {
    expect(ds.bands.get("pm/ua")!.currency).toBe("USD");
    expect(ds.locations.get("ua")!.currency).toBe("UAH");
  });

  it("says so in the source name whenever a source is unverified", () => {
    const unlabelled: string[] = [];
    const check = (where: string, s: { name: string; verified: boolean }) => {
      if (!s.verified && !/unverified/i.test(s.name)) unlabelled.push(`${where}: "${s.name}"`);
    };
    for (const [id, list] of ds.rules) for (const r of list) check(`tax/${id}`, r.source);
    for (const [key, b] of ds.bands) for (const s of b.sources) check(`bands/${key}`, s);
    for (const [id, l] of ds.locations) {
      check(`locations/${id} costOfLiving`, l.costOfLiving.source);
      check(`locations/${id} overhead`, l.overhead.source);
    }
    expect(unlabelled).toEqual([]);
  });

  it("carries only verified sources for FX", () => {
    expect(ds.fx.sources.length).toBeGreaterThan(0);
    expect(ds.fx.sources.every((s) => s.verified)).toBe(true);
  });
});
