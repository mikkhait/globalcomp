/**
 * Percentile route of band-build: one occupation-wide distribution (e.g. BLS OEWS)
 * -> L2..L6 bands through a written level model.
 *
 * The model is an assumption, not a measurement: OEWS has no seniority levels.
 * So a band built this way is always `low` confidence, says so in its sources and
 * level mapping, and is only built for locations the model lists in `appliesTo`.
 *
 * Expected values below are worked by hand from the real CA Software Developers
 * OEWS May 2025 figures (P10 105060, P25 136990, P50 174410, P75 216670,
 * P90 272670) with piecewise-linear interpolation between published points.
 */
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { stringify } from "yaml";
import { LevelModelSchema, type LevelModel, type PercentileExtract } from "../../src/data/rawSchema";
import {
  buildPercentileBand,
  checkDrift,
  loadExtracts,
  loadPercentileExtracts,
  renderBand,
  setBandsDirOverride,
  setRawDirOverride,
  valueAtPercentile,
} from "../../scripts/band-build";

const POINTS = { p10: 105060, p25: 136990, p50: 174410, p75: 216670, p90: 272670 };

const MODEL: LevelModel = {
  name: "occupation-slices-test",
  description: "test model",
  appliesTo: ["us-ca"],
  includeProxy: false,
  levels: {
    L2: { p25: 12.5, p50: 20, p75: 27.5 },
    L3: { p25: 27.5, p50: 35, p75: 42.5 },
    L4: { p25: 42.5, p50: 50, p75: 57.5 },
    L5: { p25: 57.5, p50: 65, p75: 72.5 },
    L6: { p25: 72.5, p50: 80, p75: 87.5 },
  },
};

const EXTRACT: PercentileExtract = {
  kind: "percentiles",
  source: {
    name: "BLS OEWS May 2025 — Software Developers (15-1252), California",
    url: "https://www.bls.gov/oes/current/oes_ca.htm",
    asOf: "2025-05-01",
    sample: "OEWS May 2025, California, employment 284390",
    verified: true,
  },
  role: "engineer",
  location: "us-ca",
  currency: "USD",
  occupation: { system: "SOC 2018", code: "15-1252", title: "Software Developers", match: "direct" },
  unit: "annual",
  employment: 284390,
  points: POINTS,
  retrieval: { method: "test", seriesIds: ["x"], retrievedOn: "2026-12-09", notice: "BLS.gov cannot vouch for the data or analyses derived from these data after the data have been retrieved from BLS.gov." },
};

describe("valueAtPercentile", () => {
  it("returns the published value at each published percentile", () => {
    expect([10, 25, 50, 75, 90].map((q) => valueAtPercentile(POINTS, q))).toEqual([105060, 136990, 174410, 216670, 272670]);
  });

  it("interpolates linearly between published points", () => {
    expect(valueAtPercentile(POINTS, 20)).toBeCloseTo(126346.67, 1);
    expect(valueAtPercentile(POINTS, 62.5)).toBeCloseTo(174410 + (12.5 / 25) * 42260, 5);
  });

  it("refuses to extrapolate beyond P10..P90", () => {
    expect(() => valueAtPercentile(POINTS, 5)).toThrow(/P10/);
    expect(() => valueAtPercentile(POINTS, 95)).toThrow(/P90/);
  });
});

describe("LevelModelSchema", () => {
  it("accepts a model whose slices are ordered and inside P10..P90", () => {
    expect(LevelModelSchema.safeParse(MODEL).success).toBe(true);
  });

  it("rejects a slice outside P10..P90", () => {
    const bad = structuredClone(MODEL);
    bad.levels.L2.p25 = 5;
    expect(LevelModelSchema.safeParse(bad).success).toBe(false);
  });

  it("rejects a level whose P50 does not rise above the level below", () => {
    const bad = structuredClone(MODEL);
    bad.levels.L4.p50 = 35;
    expect(LevelModelSchema.safeParse(bad).success).toBe(false);
  });

  it("rejects a slice that is not p25 <= p50 <= p75", () => {
    const bad = structuredClone(MODEL);
    bad.levels.L3.p25 = 50;
    expect(LevelModelSchema.safeParse(bad).success).toBe(false);
  });
});

describe("buildPercentileBand", () => {
  const band = buildPercentileBand(EXTRACT, MODEL);

  it("slices the occupation's distribution per the model, rounded to whole dollars", () => {
    expect(band.levels).toEqual({
      L2: { p25: 110382, p50: 126347, p75: 140732 },
      L3: { p25: 140732, p50: 151958, p75: 163184 },
      L4: { p25: 163184, p50: 174410, p75: 187088 },
      L5: { p25: 187088, p50: 199766, p75: 212444 },
      L6: { p25: 212444, p50: 235337, p75: 263337 },
    });
  });

  it("is always low confidence, however good the source: the level split is assumed", () => {
    expect(band.confidence).toBe("low");
  });

  it("says in the source that it is derived, not published, and keeps the source's own date and url", () => {
    expect(band.sources).toHaveLength(1);
    expect(band.sources[0]!.name).toBe("Derived from BLS OEWS May 2025 — Software Developers (15-1252), California");
    expect(band.sources[0]!.asOf).toBe("2025-05-01");
    expect(band.sources[0]!.url).toBe(EXTRACT.source.url);
    expect(band.sources[0]!.verified).toBe(true);
  });

  it("carries the access date and the source's required notice into the band, where the About page shows it", () => {
    expect(band.sources[0]!.sample).toContain("retrieved 2026-12-09");
    expect(band.sources[0]!.sample).toContain("BLS.gov cannot vouch for the data or analyses derived from these data after the data have been retrieved from BLS.gov.");
  });

  it("states the assumption in the level mapping", () => {
    expect(band.levelMapping).toContain("occupation-slices-test");
    expect(band.levelMapping).toMatch(/no seniority levels/i);
    expect(band.levelMapping).toContain("L4=P42.5–P57.5");
  });

  it("flags a proxy occupation in the sample text", () => {
    const proxy = buildPercentileBand(
      { ...EXTRACT, occupation: { ...EXTRACT.occupation, match: "proxy", title: "Project Management Specialists", code: "13-1082" } },
      MODEL,
    );
    expect(proxy.sources[0]!.sample).toMatch(/proxy occupation/i);
  });

  it("stays unverified when the underlying source is", () => {
    const unverified = buildPercentileBand(
      { ...EXTRACT, source: { ...EXTRACT.source, name: "Some table — unverified", verified: false } },
      MODEL,
    );
    expect(unverified.confidence).toBe("unverified");
  });

  it("builds bands the dataset rules accept: p25<=p50<=p75 and level-monotonic P50", () => {
    const lv = Object.values(band.levels);
    for (const l of lv) expect(l.p25 <= l.p50 && l.p50 <= l.p75).toBe(true);
    for (let i = 1; i < lv.length; i++) expect(lv[i]!.p50).toBeGreaterThan(lv[i - 1]!.p50);
  });
});

describe("repo wiring", () => {
  let root: string;
  let rawDir: string;
  let bandsDir: string;

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), "gc-band-pct-"));
    rawDir = join(root, "raw");
    bandsDir = join(root, "bands");
    mkdirSync(join(rawDir, "us-ca", "engineer"), { recursive: true });
    mkdirSync(join(rawDir, "us-ny", "engineer"), { recursive: true });
    mkdirSync(join(bandsDir, "engineer"), { recursive: true });
    setRawDirOverride(rawDir);
    setBandsDirOverride(bandsDir);
    writeFileSync(join(rawDir, "us-ca", "engineer", "bls.yaml"), stringify(EXTRACT));
    writeFileSync(join(rawDir, "us-ny", "engineer", "bls.yaml"), stringify({ ...EXTRACT, location: "us-ny" }));
  });

  afterEach(() => {
    setRawDirOverride(null);
    setBandsDirOverride(null);
    rmSync(root, { recursive: true, force: true });
  });

  it("only cells in the model's appliesTo are held to their committed band", () => {
    const pct = loadPercentileExtracts();
    // us-ny has raw data but is not adopted: no band expected, no drift reported.
    expect(checkDrift(loadExtracts(), pct, MODEL)).toEqual(["engineer/us-ca: no committed band file"]);

    writeFileSync(join(bandsDir, "engineer", "us-ca.yaml"), renderBand(buildPercentileBand(EXTRACT, MODEL)));
    expect(checkDrift(loadExtracts(), pct, MODEL)).toEqual([]);

    writeFileSync(join(bandsDir, "engineer", "us-ca.yaml"), renderBand(buildPercentileBand(EXTRACT, MODEL)).replace("L4:", "L4:\n    x: 1").replace("x: 1", "p0: 1"));
    expect(checkDrift(loadExtracts(), pct, MODEL).length).toBe(1);
  });

  it("leaves a proxy-occupation cell on its existing band unless the model opts in", () => {
    const proxy = { ...EXTRACT, role: "pm", occupation: { ...EXTRACT.occupation, match: "proxy", code: "13-1082", title: "Project Management Specialists" } };
    mkdirSync(join(rawDir, "us-ca", "pm"), { recursive: true });
    writeFileSync(join(rawDir, "us-ca", "pm", "bls.yaml"), stringify(proxy));
    writeFileSync(join(bandsDir, "engineer", "us-ca.yaml"), renderBand(buildPercentileBand(EXTRACT, MODEL)));
    const pct = loadPercentileExtracts();
    expect(checkDrift(loadExtracts(), pct, MODEL)).toEqual([]); // pm/us-ca not expected
    expect(checkDrift(loadExtracts(), pct, { ...MODEL, includeProxy: true })).toEqual(["pm/us-ca: no committed band file"]);
  });

  it("refuses to build a cell from more than one percentile extract", () => {
    writeFileSync(join(rawDir, "us-ca", "engineer", "other.yaml"), stringify(EXTRACT));
    const pct = loadPercentileExtracts();
    expect(() => checkDrift(loadExtracts(), pct, MODEL)).toThrow(/more than one percentile extract/);
  });
});
