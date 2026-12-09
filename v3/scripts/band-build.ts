/**
 * Band-build pipeline: raw public extracts -> schema-validated band YAML.
 *
 * The design (section 6.1) says: "Band files are produced by a documented
 * `band-build` step from raw source extracts kept in the repo (public data
 * only), so any band can be regenerated and audited."
 *
 * This script:
 * - Reads raw extracts from data/raw/extracts/
 * - Computes P25/P50/P75 per role x location x level
 * - Writes band YAML files to data/bands/<role>/<location>.yaml
 * - Every output value carries its source chain (raw extract -> band).
 *
 * Raw extract format (one file per source per location-role cell):
 *   data/raw/extracts/<location>/<role>/<source-slug>.yaml
 *
 * Example extract:
 *   source: { name, url, asOf, sample, verified }
 *   role: "engineer"
 *   location: "us-ca"
 *   levelMap: { "L2": "entry", "L3": "mid", "L4": "senior", "L5": "staff", "L6": "principal" }
 *   data: [ { level, salary } ]  // raw observations in local currency, annual
 *
 * The build computes percentiles per mapped level and writes the band file.
 *
 * Usage:
 *   tsx scripts/band-build.ts              # write all bands
 *   tsx scripts/band-build.ts --role engineer --location us-ca  # one cell
 *   tsx scripts/band-build.ts --check       # validate, no write
 */
import { mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { parseArgs } from "node:util";
import { parse } from "yaml";
import { stringify } from "yaml";
import { BandSetSchema, type BandSet } from "../src/data/schema";
import { LEVEL_IDS, LOCATION_IDS, ROLE_IDS, type BandKey, type LevelId, type LocationId, type RoleId } from "../src/data/ids";

const ROOT = join(import.meta.dirname, "..");
const RAW_DIR = join(ROOT, "data/raw/extracts");
let RAW_DIR_OVERRIDE: string | null = null;
export function setRawDirOverride(dir: string | null) { RAW_DIR_OVERRIDE = dir; }
export function getRawDir(): string { return RAW_DIR_OVERRIDE ?? RAW_DIR; }
const BANDS_DIR = join(ROOT, "data/bands");

const { values } = parseArgs({
  options: {
    check: { type: "boolean" },
    role: { type: "string" },
    location: { type: "string" },
    list: { type: "boolean" },
  },
});

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) throw new Error("empty array");
  const idx = (sorted.length - 1) * p;
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  // lo/hi are valid indices because sorted is non-empty and 0 <= p <= 1
  const loVal = sorted[lo]!;
  const hiVal = sorted[hi]!;
  if (lo === hi) return loVal;
  return loVal + (hiVal - loVal) * (idx - lo);
}

function computePoints(vals: number[]): { p25: number; p50: number; p75: number } {
  const s = [...vals].sort((a, b) => a - b);
  return { p25: Math.round(percentile(s, 0.25)), p50: Math.round(percentile(s, 0.5)), p75: Math.round(percentile(s, 0.75)) };
}

interface RawExtract {
  source: { name: string; url?: string; asOf: string; sample?: string; verified: boolean };
  role: RoleId;
  location: LocationId;
  levelMap: Record<string, LevelId>;
  data: Array<{ level: string; salary: number }>;
}

export function loadExtracts(): Map<string, RawExtract[]> {
  const map = new Map<string, RawExtract[]>();
  const rawDir = getRawDir();
  if (!statSync(rawDir, { throwIfNoEntry: false })?.isDirectory()) return map;

  for (const locDir of readdirSync(RAW_DIR)) {
    const locPath = join(rawDir, locDir);
    if (!statSync(locPath).isDirectory()) continue;
    for (const roleDir of readdirSync(locPath)) {
      const rolePath = join(locPath, roleDir);
      if (!statSync(rolePath).isDirectory()) continue;
      for (const file of readdirSync(rolePath)) {
        if (!file.endsWith(".yaml")) continue;
        const raw = parse(readFileSync(join(rolePath, file), "utf8")) as RawExtract;
        const key = `${raw.role}/${raw.location}`;
        const arr = map.get(key) ?? [];
        arr.push(raw);
        map.set(key, arr);
      }
    }
  }
  return map;
}

export function buildBand(extracts: RawExtract[], role: RoleId, location: LocationId): BandSet {
  const byLevel: Record<LevelId, number[]> = {} as any;
  const sources: BandSet["sources"] = [];
  let currency = "USD";

  for (const ext of extracts) {
    if (ext.role !== role || ext.location !== location) continue;
    const src = {
      name: ext.source.name,
      url: ext.source.url,
      asOf: ext.source.asOf,
      verified: ext.source.verified,
      sample: ext.source.sample,
    };
    sources.push(src);
    for (const d of ext.data) {
      const lvl = ext.levelMap[d.level];
      if (!lvl) continue;
      const arr = byLevel[lvl] ?? [];
      arr.push(d.salary);
      byLevel[lvl] = arr;
    }
  }

  const levels: BandSet["levels"] = {} as any;
  for (const lvl of LEVEL_IDS) {
    const vals = byLevel[lvl];
    const vals2 = vals;
    if (!vals2 || vals2.length === 0) {
      throw new Error(`no data for ${role}/${location}/${lvl} in any extract`);
    }
    levels[lvl] = computePoints(vals);
  }

  let confidence: BandSet["confidence"] = "low";
  const srcCount = sources.filter((s) => s.verified).length;
  if (srcCount >= 2) confidence = "high";
  else if (srcCount === 1) confidence = "medium";

  return {
    role,
    location,
    currency,
    levels,
    confidence,
    sources,
    levelMapping: JSON.stringify(Object.fromEntries(
      extracts.flatMap((e) => Object.entries(e.levelMap)),
    )),
  };
}

function writeBand(band: BandSet, checkOnly: boolean): void {
  const path = join(BANDS_DIR, band.role, `${band.location}.yaml`);
  const rel = relative(ROOT, path);
  if (checkOnly) {
    console.log(`[check] would write ${rel}`);
    return;
  }
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, stringify(band, { lineWidth: 0, aliasDuplicateObjects: false }));
  console.log(`wrote ${rel}`);
}

async function main(): Promise<void> {
  const checkOnly = values.check ?? false;
  if (values.list) {
    const extracts = loadExtracts();
    for (const [key, arr] of extracts) {
      console.log(`${key}: ${arr.length} extract(s)`);
      for (const e of arr) console.log(`  - ${e.source.name} (${e.source.asOf})`);
    }
    return;
  }

  const extracts = loadExtracts();
  if (extracts.size === 0) {
    console.error("no raw extracts found under data/raw/extracts/");
    process.exit(1);
  }

  if (values.role && values.location) {
    const key = `${values.role}/${values.location}`;
    const arr = extracts.get(key);
    if (!arr) {
      console.error(`no extracts for ${key}`);
      process.exit(1);
    }
    const band = buildBand(arr, values.role as RoleId, values.location as LocationId);
    BandSetSchema.parse(band);
    writeBand(band, checkOnly);
    return;
  }

  for (const [key, arr] of extracts) {
    const [role, location] = key.split("/") as [RoleId, LocationId];
    const band = buildBand(arr, role, location);
    BandSetSchema.parse(band);
    writeBand(band, checkOnly);
  }
}

// Only run main when this script is executed directly, not when imported.
if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
