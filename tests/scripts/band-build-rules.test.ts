/**
 * Band-build rules: where it reads, how it labels confidence, what it refuses,
 * and how it reports a change to a published number.
 *
 * Confidence follows the fair-pay definition (design spec section 5):
 *   high   - two or more independent verified sources agree within 15% at P50
 *   medium - one solid source, or verified sources that disagree by more than 15%
 *   unverified - no verified source (the band says so; it is never promoted)
 */
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { stringify } from "yaml";
import {
  buildBand,
  checkDrift,
  describeChange,
  loadExtracts,
  loadPercentileExtracts,
  renderBand,
  setBandsDirOverride,
  setRawDirOverride,
} from "../../scripts/band-build";

const LEVELS = ["entry", "mid", "senior", "lead", "principal"] as const;
const LEVEL_MAP = { entry: "L2", mid: "L3", senior: "L4", lead: "L5", principal: "L6" };

/** Three observations per level, centred on `base * (1 + 0.5 * levelIndex)`. */
function extract(over: {
  name?: string;
  verified?: boolean;
  scale?: number;
  location?: string;
  currency?: string;
  role?: string;
}) {
  const scale = over.scale ?? 1;
  const data = LEVELS.flatMap((level, i) => {
    const centre = 100000 * (1 + 0.5 * i) * scale;
    return [0.9, 1, 1.1].map((f) => ({ level, salary: Math.round(centre * f) }));
  });
  return {
    source: {
      name: over.name ?? "Source A",
      url: "https://example.com/a",
      asOf: "2026-01-01",
      sample: "n=3 per level",
      verified: over.verified ?? true,
    },
    role: over.role ?? "engineer",
    location: over.location ?? "pl",
    ...(over.currency ? { currency: over.currency } : {}),
    levelMap: LEVEL_MAP,
    data,
  };
}

let root: string;
let rawDir: string;
let bandsDir: string;

function writeExtract(file: string, e: ReturnType<typeof extract>) {
  const dir = join(rawDir, e.location, e.role);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, file), stringify(e));
}

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "gc-band-rules-"));
  rawDir = join(root, "raw");
  bandsDir = join(root, "bands");
  mkdirSync(rawDir, { recursive: true });
  mkdirSync(bandsDir, { recursive: true });
  setRawDirOverride(rawDir);
  setBandsDirOverride(bandsDir);
});

afterEach(() => {
  setRawDirOverride(null);
  setBandsDirOverride(null);
  rmSync(root, { recursive: true, force: true });
});

describe("loadExtracts", () => {
  it("reads the override directory, not the repo's own data/raw tree", () => {
    // "pl" has no extracts in the real tree; a loader that lists the real
    // directory finds nothing for it.
    writeExtract("a.yaml", extract({ location: "pl" }));
    expect([...loadExtracts().keys()]).toEqual(["engineer/pl"]);
  });
});

describe("percentile extracts", () => {
  const percentileExtract = {
    kind: "percentiles",
    source: { name: "Stats Office", url: "https://example.com/p", asOf: "2025-05-01", verified: true },
    role: "engineer",
    location: "pl",
    currency: "PLN",
    occupation: { system: "SOC 2018", code: "15-1252", title: "Software Developers", match: "direct" },
    unit: "annual",
    employment: 1000,
    points: { p10: 10, p25: 25, p50: 50, p75: 75, p90: 90 },
    retrieval: { method: "test", seriesIds: ["x"], retrievedOn: "2026-12-09", notice: "n" },
  };

  it("are not observations: loadExtracts skips them and loadPercentileExtracts finds them", () => {
    writeExtract("obs.yaml", extract({}));
    const dir = join(rawDir, "pl", "engineer");
    writeFileSync(join(dir, "pct.yaml"), stringify(percentileExtract));
    expect(loadExtracts().get("engineer/pl")!.length).toBe(1);
    const pct = loadPercentileExtracts().get("engineer/pl")!;
    expect(pct.map((e) => e.points.p50)).toEqual([50]);
  });

  it("never reach buildBand, so landing raw data cannot change a published band", () => {
    const dir = join(rawDir, "pl", "engineer");
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, "pct.yaml"), stringify(percentileExtract));
    expect(loadExtracts().size).toBe(0);
    expect(checkDrift(loadExtracts())).toEqual([]);
  });
});

describe("confidence", () => {
  const cell = (list: ReturnType<typeof extract>[]) => {
    list.forEach((e, i) => writeExtract(`s${i}.yaml`, e));
    return buildBand(loadExtracts().get("engineer/pl")!, "engineer", "pl");
  };

  it("is medium for a single verified source", () => {
    expect(cell([extract({})]).confidence).toBe("medium");
  });

  it("is high when two verified sources agree within 15% at every P50", () => {
    const band = cell([extract({ name: "A" }), extract({ name: "B", scale: 1.1 })]);
    expect(band.confidence).toBe("high");
  });

  it("is medium when two verified sources disagree by more than 15%", () => {
    const band = cell([extract({ name: "A" }), extract({ name: "B", scale: 1.3 })]);
    expect(band.confidence).toBe("medium");
  });

  it("is unverified, not low, when no source is verified", () => {
    const band = cell([extract({ name: "Source — unverified", verified: false })]);
    expect(band.confidence).toBe("unverified");
  });

  it("does not let an unverified source lift a verified one to high", () => {
    const band = cell([extract({ name: "A" }), extract({ name: "B — unverified", verified: false })]);
    expect(band.confidence).toBe("medium");
  });

  it("keeps unverified observations out of the numbers once a verified source exists", () => {
    const alone = cell([extract({ name: "A" })]);
    rmSync(rawDir, { recursive: true, force: true });
    mkdirSync(rawDir, { recursive: true });
    const mixed = cell([extract({ name: "A" }), extract({ name: "B — unverified", verified: false, scale: 3 })]);
    expect(mixed.levels).toEqual(alone.levels);
    expect(mixed.sources.map((s) => s.name)).toEqual(["A"]);
  });
});

describe("refusals", () => {
  it("refuses an unverified source whose name does not say unverified", () => {
    writeExtract("a.yaml", extract({ name: "Looks Official", verified: false }));
    expect(() => buildBand(loadExtracts().get("engineer/pl")!, "engineer", "pl")).toThrow(/unverified/i);
  });
});

describe("currency", () => {
  it("takes the currency from the extract instead of assuming USD", () => {
    writeExtract("a.yaml", extract({ currency: "PLN" }));
    const band = buildBand(loadExtracts().get("engineer/pl")!, "engineer", "pl");
    expect(band.currency).toBe("PLN");
  });

  it("refuses extracts of one cell that disagree on currency", () => {
    writeExtract("a.yaml", extract({ name: "A", currency: "PLN" }));
    writeExtract("b.yaml", extract({ name: "B", currency: "EUR" }));
    expect(() => buildBand(loadExtracts().get("engineer/pl")!, "engineer", "pl")).toThrow(/currency/i);
  });
});

describe("drift", () => {
  it("reports a built cell whose committed band file is missing or different", () => {
    writeExtract("a.yaml", extract({}));
    expect(checkDrift(loadExtracts())).toEqual(["engineer/pl: no committed band file"]);

    const band = buildBand(loadExtracts().get("engineer/pl")!, "engineer", "pl");
    mkdirSync(join(bandsDir, "engineer"), { recursive: true });
    writeFileSync(join(bandsDir, "engineer", "pl.yaml"), renderBand(band));
    expect(checkDrift(loadExtracts())).toEqual([]);

    writeFileSync(join(bandsDir, "engineer", "pl.yaml"), renderBand(band).replace("medium", "high"));
    expect(checkDrift(loadExtracts())).toEqual(["engineer/pl: committed band differs from the extracts"]);
  });
});

describe("describeChange", () => {
  const before = {
    role: "engineer",
    location: "pl",
    currency: "PLN",
    confidence: "unverified",
    sources: [{ name: "earlier estimate — unverified", asOf: "2026-12-01", verified: false }],
    levels: {
      L2: { p25: 100, p50: 200, p75: 300 },
      L3: { p25: 100, p50: 200, p75: 300 },
      L4: { p25: 100, p50: 200, p75: 300 },
      L5: { p25: 100, p50: 200, p75: 300 },
      L6: { p25: 100, p50: 200, p75: 300 },
    },
  } as const;

  it("lists every level's P50 move as an absolute and a percent change", () => {
    const after = structuredClone(before) as any;
    after.levels.L4.p50 = 150;
    after.confidence = "medium";
    const lines = describeChange(before as any, after);
    expect(lines).toContain("engineer/pl L4 p50 200 -> 150 (-25.0%)");
    expect(lines).toContain("engineer/pl confidence unverified -> medium");
    expect(lines.some((l) => l.includes("L3"))).toBe(false);
  });

  it("says plainly when nothing changed", () => {
    expect(describeChange(before as any, structuredClone(before) as any)).toEqual([]);
  });
});
