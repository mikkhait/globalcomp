/**
 * Band rules, from the design doc (section 7):
 *   - P25 <= P50 <= P75
 *   - level-monotonic: L(n+1) P50 > L(n) P50
 *   - every band has at least one source, and every source carries a date
 *
 * The level-monotonic rule is checked against a registered list of known
 * legacy violations instead of being skipped. The test compares the actual
 * violation set with that list, so a NEW violation fails the build, and a
 * violation that has been fixed has to be removed from the list.
 *
 * The two registered bands are legacy v2.11.0 numbers (confidence
 * "unverified") that predate this rule. Re-sourcing them is plan 3, fair-pay
 * bands from public data. Changing the numbers themselves is a product call,
 * not a builder call, so this change does not touch them.
 */
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { LEVEL_IDS } from "../../src/data/ids";
import { loadDataset } from "../../src/data/load";

const ds = loadDataset(join(import.meta.dirname, "../../data"));

/** Legacy bands whose L5 p50 sits below L4. Expected to shrink in plan 3. */
const KNOWN_LEVEL_MONOTONIC_DEFECTS = ["dataEngineer/uk:L4->L5", "designer/uk:L4->L5"];

/** Adjacent levels, in order. */
const LEVEL_PAIRS = [
  ["L2", "L3"],
  ["L3", "L4"],
  ["L4", "L5"],
  ["L5", "L6"],
] as const;

/** Every level-monotonic violation in the dataset, as "role/location:Lx->Ly". */
function levelMonotonicViolations(): string[] {
  const out: string[] = [];
  for (const [key, band] of ds.bands) {
    for (const [fromLevel, toLevel] of LEVEL_PAIRS) {
      const from = band.levels[fromLevel];
      const to = band.levels[toLevel];
      if (from && to && to.p50 <= from.p50) {
        out.push(`${key}:${fromLevel}->${toLevel}`);
      }
    }
  }
  return out.sort();
}

describe("band rules", () => {
  it("carries a band for every role x location", () => {
    expect(ds.bands.size).toBe(60);
  });

  it("gives every band all five levels", () => {
    const missing: string[] = [];
    for (const [key, band] of ds.bands) {
      for (const level of LEVEL_IDS) {
        if (!band.levels[level]) missing.push(`${key}/${level}`);
      }
    }
    expect(missing).toEqual([]);
  });

  it("keeps P25 <= P50 <= P75 for every band and level", () => {
    const bad: string[] = [];
    for (const [key, band] of ds.bands) {
      for (const level of LEVEL_IDS) {
        const b = band.levels[level];
        if (!b) continue;
        if (!(b.p25 <= b.p50 && b.p50 <= b.p75)) {
          bad.push(`${key}/${level}: p25=${b.p25} p50=${b.p50} p75=${b.p75}`);
        }
      }
    }
    expect(bad).toEqual([]);
  });

  it("gives every band at least one source, and every source a date", () => {
    const bad: string[] = [];
    for (const [key, band] of ds.bands) {
      if (band.sources.length === 0) {
        bad.push(`${key}: no source`);
        continue;
      }
      for (const s of band.sources) {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(s.asOf)) {
          bad.push(`${key}: source "${s.name}" has asOf "${s.asOf}"`);
        }
      }
    }
    expect(bad).toEqual([]);
  });

  it("is level-monotonic in P50, except for the registered legacy defects", () => {
    expect(levelMonotonicViolations()).toEqual(KNOWN_LEVEL_MONOTONIC_DEFECTS);
  });

  it("reports the same legacy defects through the loader's warnings", () => {
    // The loader warns for unverified bands and fails for bands that carry a
    // real source. Both must name exactly the registered defects.
    expect([...ds.warnings].sort()).toEqual([
      "dataEngineer/uk: L5 p50 not above L4",
      "designer/uk: L5 p50 not above L4",
    ]);
  });
});
