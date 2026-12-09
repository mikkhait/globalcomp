/**
 * Band-build pipeline test: verifies the extract -> band pipeline on a fixture.
 * Uses a minimal in-memory extract rather than the real data tree.
 */
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { describe, expect, it, afterAll, beforeAll } from "vitest";
import { stringify } from "yaml";
import { LEVEL_IDS } from "../../src/data/ids";
import { buildBand, loadExtracts, setRawDirOverride } from "../../scripts/band-build";

const FIXTURE_ROOT = mkdtempSync(join(tmpdir(), "gc-band-build-"));

beforeAll(() => {
  setRawDirOverride(FIXTURE_ROOT);
  // Create a minimal raw extract for us-ca/engineer
  const dir = join(FIXTURE_ROOT, "us-ca", "engineer");
  mkdirSync(dir, { recursive: true });
  const extract = {
    source: {
      name: "Test Source",
      url: "https://example.com",
      asOf: "2024-01-01",
      verified: true,
      sample: "n=100",
    },
    role: "engineer",
    location: "us-ca",
    levelMap: {
      entry: "L2",
      mid: "L3",
      senior: "L4",
      lead: "L5",
      principal: "L6",
    },
    data: [
      { level: "entry", salary: 100000 },
      { level: "entry", salary: 120000 },
      { level: "entry", salary: 140000 },
      { level: "mid", salary: 140000 },
      { level: "mid", salary: 160000 },
      { level: "mid", salary: 180000 },
      { level: "senior", salary: 180000 },
      { level: "senior", salary: 200000 },
      { level: "senior", salary: 220000 },
      { level: "lead", salary: 220000 },
      { level: "lead", salary: 240000 },
      { level: "lead", salary: 260000 },
      { level: "principal", salary: 260000 },
      { level: "principal", salary: 280000 },
      { level: "principal", salary: 300000 },
    ],
  };
  writeFileSync(join(dir, "test-source.yaml"), stringify(extract));
});

afterAll(() => {
  setRawDirOverride(null);
  rmSync(FIXTURE_ROOT, { recursive: true, force: true });
});

describe("band-build pipeline", () => {
  it("loads the fixture extract", () => {
    const extracts = loadExtracts();
    const arr = extracts.get("engineer/us-ca")!;
    expect(arr.length).toBe(1);
    expect(arr[0]!.source.name).toBe("Test Source");
  });

  it("builds a band with P25 <= P50 <= P75 for all levels", () => {
    const extracts = loadExtracts();
    const arr = extracts.get("engineer/us-ca")!;
    const band = buildBand(arr, "engineer", "us-ca");

    expect(band.role).toBe("engineer");
    expect(band.location).toBe("us-ca");
    expect(band.currency).toBe("USD");
    expect(band.confidence).toBe("medium");
    expect(band.sources.length).toBe(1);
    expect(band.sources[0]!.name).toBe("Test Source");

    for (const lvl of LEVEL_IDS) {
      const b = band.levels[lvl];
      expect(b.p25).toBeLessThanOrEqual(b.p50);
      expect(b.p50).toBeLessThanOrEqual(b.p75);
      expect(b.p25).toBeGreaterThan(0);
    }
  });

  it("produces level-monotonic P50 (L2 < L3 < L4 < L5 < L6)", () => {
    const extracts = loadExtracts();
    const arr = extracts.get("engineer/us-ca")!;
    const band = buildBand(arr, "engineer", "us-ca");

    let prev = -1;
    for (const lvl of LEVEL_IDS) {
      expect(band.levels[lvl].p50).toBeGreaterThan(prev);
      prev = band.levels[lvl].p50;
    }
  });

  it("includes the level mapping in the output", () => {
    const extracts = loadExtracts();
    const arr = extracts.get("engineer/us-ca")!;
    const band = buildBand(arr, "engineer", "us-ca");
    expect(band.levelMapping).toContain("entry");
    expect(band.levelMapping).toContain("L2");
  });
});
