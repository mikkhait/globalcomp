import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { compensationData } from "../../../data.js";
import { LEVEL_IDS, type LocationId } from "../../src/data/ids";
import { loadDataset } from "../../src/data/load";

const v2 = compensationData as any;
const ds = loadDataset(join(import.meta.dirname, "../../data"));

const V2_TO_V3: Record<string, LocationId[]> = {
  usa: ["us-ca", "us-ny", "us-tx", "us-wa"],
  uk: ["uk"],
  germany: ["de"],
  spain: ["es"],
  poland: ["pl"],
  lithuania: ["lt"],
  slovakia: ["sk"],
  canada: ["ca-bc"],
  ukraine: ["ua"],
};

describe("v2 → v3 migration", () => {
  it("loads completely, with exactly the two known UK level inversions as warnings", () => {
    expect([...ds.warnings].sort()).toEqual(["dataEngineer/uk: L5 p50 not above L4", "designer/uk: L5 p50 not above L4"]);
  });

  it("carries every v2 band across unchanged (p25 = min, p75 = max)", () => {
    let checked = 0;
    for (const [v2Country, locs] of Object.entries(V2_TO_V3)) {
      for (const [role, levels] of Object.entries(v2.countries[v2Country].roles as Record<string, any>)) {
        for (const loc of locs) {
          const band = ds.bands.get(`${role}/${loc}` as any);
          expect(band, `${role}/${loc}`).toBeDefined();
          for (const level of LEVEL_IDS) {
            expect(band!.levels[level].p25).toBe(levels[level].min);
            expect(band!.levels[level].p75).toBe(levels[level].max);
          }
          expect(band!.confidence).toBe("unverified");
          checked++;
        }
      }
    }
    expect(checked).toBe(60);
  });

  it("gives all four US states the same earlier-estimate band", () => {
    const { location: _a, ...ca } = ds.bands.get("engineer/us-ca")!;
    const { location: _b, ...tx } = ds.bands.get("engineer/us-tx")!;
    expect(tx).toEqual(ca);
  });

  it("keeps Ukrainian bands in USD while taxes are in UAH", () => {
    expect(ds.bands.get("pm/ua")!.currency).toBe("USD");
    expect(ds.locations.get("ua")!.currency).toBe("UAH");
  });

  it("renames productManager to pm and upper-cases level keys in content", () => {
    expect(ds.content.roles.pm!.L4!.title).toBe(v2.roleDefinitions.productManager.l4.title);
  });

  it("writes flat-rate tax only for locations without tax components", () => {
    expect([...ds.rules.keys()].sort()).toEqual(["de", "es", "lt", "pl", "sk", "ua"]);
  });

  it("marks every migrated tax rule set and band as unverified", () => {
    for (const list of ds.rules.values()) for (const r of list) expect(r.source.verified).toBe(false);
    for (const b of ds.bands.values()) expect(b.sources[0]!.verified).toBe(false);
  });

  it("migrates FX with verified provenance", () => {
    expect(ds.fx.month).toBe("2026-12");
    expect(ds.fx.usdPerUnit.EUR).toBe(1.0907);
    expect(ds.fx.sources.every((s) => s.verified)).toBe(true);
  });
});
