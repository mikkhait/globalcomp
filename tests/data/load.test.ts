import { cpSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parse, stringify } from "yaml";
import { DataError, loadDataset } from "../../src/data/load";

const FIXTURE = join(import.meta.dirname, "../fixtures/data-min");

/** Copy the fixture to a temp dir and let the test edit one YAML file in it. */
function fixtureWith(edit?: { file: string; change: (doc: any) => any }): string {
  const dir = mkdtempSync(join(tmpdir(), "gc-data-"));
  cpSync(FIXTURE, dir, { recursive: true });
  if (edit) {
    const p = join(dir, edit.file);
    writeFileSync(p, stringify(edit.change(parse(readFileSync(p, "utf8")))));
  }
  return dir;
}

const partial = { requireComplete: false } as const;

describe("loadDataset", () => {
  it("loads the valid fixture with no warnings", () => {
    const ds = loadDataset(FIXTURE, partial);
    expect(ds.warnings).toEqual([]);
    expect(ds.locations.get("pl")?.currency).toBe("PLN");
    expect(ds.bands.get("engineer/pl")?.levels.L4.p50).toBe(45000);
    expect(ds.rules.get("pl")).toHaveLength(1);
  });

  it("rejects a contractor model that points at a tax component nobody defined", () => {
    const dir = fixtureWith({ file: "locations/pl.yaml", change: (d) => ({ ...d, models: { b2b: { taxComponents: ["no-such-component"] } } }) });
    expect(() => loadDataset(dir, partial)).toThrow(/model "b2b" uses unknown tax component "no-such-component"/);
  });

  it("rejects a model id the engine does not know", () => {
    const dir = fixtureWith({ file: "locations/pl.yaml", change: (d) => ({ ...d, models: { freelancer: { taxComponents: ["x"] } } }) });
    expect(() => loadDataset(dir, partial)).toThrow(DataError);
  });

  it("requires every location by default", () => {
    expect(() => loadDataset(FIXTURE)).toThrow(DataError);
    expect(() => loadDataset(FIXTURE)).toThrow(/us-ca/);
  });

  it("fails at load time, naming the currency, when an FX rate is missing", () => {
    const dir = fixtureWith({ file: "fx/2026-12.yaml", change: (d) => ({ ...d, usdPerUnit: {} }) });
    expect(() => loadDataset(dir, partial)).toThrow(DataError);
    expect(() => loadDataset(dir, partial)).toThrow(/PLN/);
  });

  it("rejects a verified band whose L5 pays less than L4", () => {
    const dir = fixtureWith({
      file: "bands/engineer/pl.yaml",
      change: (d) => ({ ...d, levels: { ...d.levels, L5: { p25: 40000, p50: 44000, p75: 48000 } } }),
    });
    expect(() => loadDataset(dir, partial)).toThrow(/L5 p50 not above L4/);
  });

  it("only warns about the same inversion in an unverified band", () => {
    const dir = fixtureWith({
      file: "bands/engineer/pl.yaml",
      change: (d) => ({ ...d, confidence: "unverified", levels: { ...d.levels, L5: { p25: 40000, p50: 44000, p75: 48000 } } }),
    });
    expect(loadDataset(dir, partial).warnings).toEqual(["engineer/pl: L5 p50 not above L4"]);
  });

  it("rejects a band with p25 above p50", () => {
    const dir = fixtureWith({
      file: "bands/engineer/pl.yaml",
      change: (d) => ({ ...d, levels: { ...d.levels, L3: { p25: 36000, p50: 35000, p75: 40000 } } }),
    });
    expect(() => loadDataset(dir, partial)).toThrow(DataError);
  });

  it("uses the latest FX month", () => {
    const dir = fixtureWith();
    writeFileSync(
      join(dir, "fx/2026-10.yaml"),
      stringify({ month: "2026-10", usdPerUnit: { PLN: 0.2583 }, sources: [{ name: "x", asOf: "2026-10-01", verified: true }] }),
    );
    expect(loadDataset(dir, partial).fx.month).toBe("2026-12");
  });

  it("rejects two rule sets for one location with the same effectiveFrom", () => {
    const dir = fixtureWith();
    cpSync(join(dir, "tax/pl/flat-rate.yaml"), join(dir, "tax/pl/flat-rate-copy.yaml"));
    expect(() => loadDataset(dir, partial)).toThrow(/effectiveFrom/);
  });

  it("wraps schema errors in DataError naming the file", () => {
    const dir = fixtureWith({ file: "locations/pl.yaml", change: (d) => ({ ...d, currency: "zł" }) });
    expect(() => loadDataset(dir, partial)).toThrow(/locations\/pl\.yaml/);
  });
});
