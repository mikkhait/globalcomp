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
import { mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { parseArgs } from "node:util";
import { parse } from "yaml";
import { stringify } from "yaml";
import { LevelModelSchema, PercentileExtractSchema, type LevelModel, type PercentileExtract } from "../src/data/rawSchema";
import { BandSetSchema, type BandSet } from "../src/data/schema";
import { LEVEL_IDS, LOCATION_IDS, ROLE_IDS, type BandKey, type LevelId, type LocationId, type RoleId } from "../src/data/ids";

const ROOT = join(import.meta.dirname, "..");
const RAW_DIR = join(ROOT, "data/raw/extracts");
let RAW_DIR_OVERRIDE: string | null = null;
export function setRawDirOverride(dir: string | null) { RAW_DIR_OVERRIDE = dir; }
export function getRawDir(): string { return RAW_DIR_OVERRIDE ?? RAW_DIR; }
const BANDS_DIR = join(ROOT, "data/bands");
let BANDS_DIR_OVERRIDE: string | null = null;
export function setBandsDirOverride(dir: string | null) { BANDS_DIR_OVERRIDE = dir; }
export function getBandsDir(): string { return BANDS_DIR_OVERRIDE ?? BANDS_DIR; }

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
  /** ISO-4217 code of the salaries in `data`. Defaults to USD. */
  currency?: string;
  levelMap: Record<string, LevelId>;
  data: Array<{ level: string; salary: number }>;
}

/** Every YAML file under the raw dir, parsed, as [path-derived key, parsed]. */
function* rawFiles(): Generator<unknown> {
  const rawDir = getRawDir();
  if (!statSync(rawDir, { throwIfNoEntry: false })?.isDirectory()) return;
  for (const locDir of readdirSync(rawDir)) {
    const locPath = join(rawDir, locDir);
    if (!statSync(locPath).isDirectory()) continue;
    for (const roleDir of readdirSync(locPath)) {
      const rolePath = join(locPath, roleDir);
      if (!statSync(rolePath).isDirectory()) continue;
      for (const file of readdirSync(rolePath)) {
        if (file.endsWith(".yaml")) yield parse(readFileSync(join(rolePath, file), "utf8"));
      }
    }
  }
}

const isPercentiles = (raw: unknown): boolean => (raw as { kind?: string } | null)?.kind === "percentiles";

/** Observation extracts: raw per-level salaries, the only input buildBand reads. */
export function loadExtracts(): Map<string, RawExtract[]> {
  const map = new Map<string, RawExtract[]>();
  for (const raw of rawFiles()) {
    if (isPercentiles(raw)) continue;
    const ext = raw as RawExtract;
    const key = `${ext.role}/${ext.location}`;
    map.set(key, [...(map.get(key) ?? []), ext]);
  }
  return map;
}

/**
 * Published-percentile extracts (e.g. BLS OEWS): audited raw data that describes
 * a whole occupation, not levels. Loading them changes no band; turning them
 * into level bands is a separate, reviewed step.
 */
export function loadPercentileExtracts(): Map<string, PercentileExtract[]> {
  const map = new Map<string, PercentileExtract[]>();
  for (const raw of rawFiles()) {
    if (!isPercentiles(raw)) continue;
    const ext = PercentileExtractSchema.parse(raw);
    const key = `${ext.role}/${ext.location}`;
    map.set(key, [...(map.get(key) ?? []), ext]);
  }
  return map;
}

/** Verified sources "agree" when, at every level, the highest P50 is at most 15% above the lowest. */
const AGREEMENT = 1.15;

function levelP50s(ext: RawExtract): Partial<Record<LevelId, number>> {
  const byLevel: Partial<Record<LevelId, number[]>> = {};
  for (const d of ext.data) {
    const lvl = ext.levelMap[d.level];
    if (!lvl) continue;
    (byLevel[lvl] ??= []).push(d.salary);
  }
  const out: Partial<Record<LevelId, number>> = {};
  for (const lvl of LEVEL_IDS) {
    const vals = byLevel[lvl];
    if (vals && vals.length > 0) out[lvl] = computePoints(vals).p50;
  }
  return out;
}

function confidenceOf(verified: RawExtract[]): BandSet["confidence"] {
  if (verified.length === 0) return "unverified";
  if (verified.length === 1) return "medium";
  const perSource = verified.map(levelP50s);
  for (const lvl of LEVEL_IDS) {
    const vals = perSource.map((p) => p[lvl]).filter((v): v is number => v !== undefined);
    if (vals.length < verified.length) return "medium"; // a source does not cover this level
    if (Math.max(...vals) > Math.min(...vals) * AGREEMENT) return "medium";
  }
  return "high";
}

export function buildBand(extracts: RawExtract[], role: RoleId, location: LocationId): BandSet {
  const cell = extracts.filter((e) => e.role === role && e.location === location);
  for (const e of cell) {
    if (!e.source.verified && !/unverified/i.test(e.source.name)) {
      throw new Error(`${role}/${location}: source "${e.source.name}" is unverified but its name does not say so`);
    }
  }
  // Unverified observations never feed a band that also has verified data: the
  // numbers would carry a verified label they have not earned.
  const verified = cell.filter((e) => e.source.verified);
  const used = verified.length > 0 ? verified : cell;

  const currencies = new Set(used.map((e) => e.currency ?? "USD"));
  if (currencies.size > 1) {
    throw new Error(`${role}/${location}: extracts disagree on currency (${[...currencies].join(", ")})`);
  }
  const currency = [...currencies][0] ?? "USD";

  const byLevel: Record<LevelId, number[]> = {} as any;
  const sources: BandSet["sources"] = [];
  for (const ext of used) {
    sources.push({
      name: ext.source.name,
      url: ext.source.url,
      asOf: ext.source.asOf,
      verified: ext.source.verified,
      sample: ext.source.sample,
    });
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
    if (!vals || vals.length === 0) {
      throw new Error(`no data for ${role}/${location}/${lvl} in any extract`);
    }
    levels[lvl] = computePoints(vals);
  }

  return {
    role,
    location,
    currency,
    levels,
    confidence: confidenceOf(verified),
    sources,
    levelMapping: JSON.stringify(Object.fromEntries(used.flatMap((e) => Object.entries(e.levelMap)))),
  };
}

const PCT_KEYS = [
  [10, "p10"],
  [25, "p25"],
  [50, "p50"],
  [75, "p75"],
  [90, "p90"],
] as const;

/** Value at percentile `q` of a distribution published at P10/25/50/75/90: linear between points, never beyond them. */
export function valueAtPercentile(points: PercentileExtract["points"], q: number): number {
  if (q < 10) throw new Error(`P${q} is below the lowest published point (P10); refusing to extrapolate`);
  if (q > 90) throw new Error(`P${q} is above the highest published point (P90); refusing to extrapolate`);
  for (let i = 1; i < PCT_KEYS.length; i++) {
    const [hiQ, hiKey] = PCT_KEYS[i]!;
    if (q <= hiQ) {
      const [loQ, loKey] = PCT_KEYS[i - 1]!;
      const lo = points[loKey];
      const hi = points[hiKey];
      return lo + ((hi - lo) * (q - loQ)) / (hiQ - loQ);
    }
  }
  return points.p90;
}

const fmtPos = (n: number) => `P${Number.isInteger(n) ? n : n.toFixed(1)}`;

/**
 * Band from one occupation-wide distribution through a level model. Always `low`
 * confidence (the level split is assumed, not measured), `unverified` if the
 * source itself is. The source line says "Derived from", because the numbers are
 * ours and the source's terms forbid presenting modified data as the source's own.
 */
export function buildPercentileBand(ext: PercentileExtract, model: LevelModel): BandSet {
  const levels = {} as BandSet["levels"];
  for (const lvl of LEVEL_IDS) {
    const slice = model.levels[lvl];
    levels[lvl] = {
      p25: Math.round(valueAtPercentile(ext.points, slice.p25)),
      p50: Math.round(valueAtPercentile(ext.points, slice.p50)),
      p75: Math.round(valueAtPercentile(ext.points, slice.p75)),
    };
  }
  const proxy =
    ext.occupation.match === "proxy"
      ? ` Proxy occupation: ${ext.occupation.title} stands in for the role.${ext.occupation.note ? ` ${ext.occupation.note}` : ""}`
      : "";
  const slices = LEVEL_IDS.map((l) => `${l}=${fmtPos(model.levels[l].p25)}–${fmtPos(model.levels[l].p75)}`).join(", ");
  return {
    role: ext.role,
    location: ext.location,
    currency: ext.currency,
    levels,
    confidence: ext.source.verified ? "low" : "unverified",
    sources: [
      {
        name: ext.source.verified ? `Derived from ${ext.source.name}` : ext.source.name,
        url: ext.source.url,
        asOf: ext.source.asOf,
        verified: ext.source.verified,
        sample: `${ext.source.sample ?? ""}; retrieved ${ext.retrieval.retrievedOn}; level bands are slices of the whole-occupation distribution (model ${model.name}).${proxy} ${ext.retrieval.notice}`.replace(/^; /, ""),
      },
    ],
    levelMapping: `Model ${model.name}: the source has no seniority levels, so each level is an assumed slice of the occupation's wage distribution (percentiles ${slices}), interpolated between the published P10/P25/P50/P75/P90.`,
  };
}

function bandsFromPercentiles(percentiles: Map<string, PercentileExtract[]>, model: LevelModel): Array<{ key: string; band: BandSet }> {
  const out: Array<{ key: string; band: BandSet }> = [];
  for (const [key, list] of [...percentiles].sort(([a], [b]) => a.localeCompare(b))) {
    const [, location] = key.split("/") as [RoleId, LocationId];
    if (!model.appliesTo.includes(location)) continue;
    if (!model.includeProxy && list.every((e) => e.occupation.match === "proxy")) continue;
    if (list.length > 1) throw new Error(`${key}: more than one percentile extract; combining sources is a decision, not a default`);
    out.push({ key, band: buildPercentileBand(list[0]!, model) });
  }
  return out;
}

export const LEVEL_MODEL_PATH = join(ROOT, "data/raw/level-model.yaml");

export function loadLevelModel(path: string = LEVEL_MODEL_PATH): LevelModel | null {
  if (!statSync(path, { throwIfNoEntry: false })?.isFile()) return null;
  return LevelModelSchema.parse(parse(readFileSync(path, "utf8")));
}

export function bandPath(role: string, location: string): string {
  return join(getBandsDir(), role, `${location}.yaml`);
}

export function renderBand(band: BandSet): string {
  return stringify(band, { lineWidth: 0, aliasDuplicateObjects: false });
}

/** One line per level whose P50 moved, plus confidence, so a rewrite of a published number is never silent. */
export function describeChange(before: BandSet, after: BandSet): string[] {
  const key = `${after.role}/${after.location}`;
  const lines: string[] = [];
  for (const lvl of LEVEL_IDS) {
    const a = before.levels[lvl]?.p50;
    const b = after.levels[lvl]?.p50;
    if (a === undefined || b === undefined || a === b) continue;
    const pct = ((b - a) / a) * 100;
    lines.push(`${key} ${lvl} p50 ${a} -> ${b} (${pct >= 0 ? "+" : ""}${pct.toFixed(1)}%)`);
  }
  if (before.confidence !== after.confidence) {
    lines.push(`${key} confidence ${before.confidence} -> ${after.confidence}`);
  }
  return lines;
}

function readCommitted(role: string, location: string): BandSet | null {
  const path = bandPath(role, location);
  if (!statSync(path, { throwIfNoEntry: false })?.isFile()) return null;
  return BandSetSchema.parse(parse(readFileSync(path, "utf8")));
}

/**
 * Cells that have raw extracts but whose committed band file is missing or is not what the extracts
 * build to. Percentile extracts count only for locations the level model lists in `appliesTo`.
 */
export function checkDrift(
  extracts: Map<string, RawExtract[]>,
  percentiles?: Map<string, PercentileExtract[]>,
  model?: LevelModel | null,
): string[] {
  const wanted = new Map<string, BandSet>();
  for (const [key, arr] of extracts) {
    const [role, location] = key.split("/") as [RoleId, LocationId];
    wanted.set(key, buildBand(arr, role, location));
  }
  if (percentiles && model) {
    for (const { key, band } of bandsFromPercentiles(percentiles, model)) {
      if (wanted.has(key)) throw new Error(`${key}: has both observation and percentile extracts; pick one`);
      wanted.set(key, band);
    }
  }
  const drift: string[] = [];
  for (const [key, band] of [...wanted].sort(([a], [b]) => a.localeCompare(b))) {
    const [role, location] = key.split("/") as [RoleId, LocationId];
    const path = bandPath(role, location);
    if (!statSync(path, { throwIfNoEntry: false })?.isFile()) {
      drift.push(`${key}: no committed band file`);
      continue;
    }
    if (readFileSync(path, "utf8") !== renderBand(band)) drift.push(`${key}: committed band differs from the extracts`);
  }
  return drift;
}

function writeBand(band: BandSet): void {
  const path = bandPath(band.role, band.location);
  const rel = relative(ROOT, path);
  const before = readCommitted(band.role, band.location);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, renderBand(band));
  console.log(`wrote ${rel}`);
  if (before) for (const line of describeChange(before, band)) console.log(`  changed: ${line}`);
}

async function main(): Promise<void> {
  const { values } = parseArgs({
    options: {
      check: { type: "boolean" },
      role: { type: "string" },
      location: { type: "string" },
      list: { type: "boolean" },
    },
  });
  const extracts = loadExtracts();
  const percentiles = loadPercentileExtracts();
  const model = loadLevelModel();
  if (values.list) {
    for (const [key, arr] of extracts) {
      console.log(`${key}: ${arr.length} extract(s)`);
      for (const e of arr) console.log(`  - ${e.source.name} (${e.source.asOf})`);
    }
    for (const [key, arr] of percentiles) {
      const first = arr[0]!;
      const adopted = model?.appliesTo.includes(first.location) && (model.includeProxy || first.occupation.match === "direct") ? "adopted" : "raw only";
      console.log(`${key}: ${arr.length} percentile extract(s) [${adopted}]`);
    }
    return;
  }

  const planned = new Map<string, BandSet>();
  for (const [key, arr] of extracts) {
    const [role, location] = key.split("/") as [RoleId, LocationId];
    planned.set(key, buildBand(arr, role, location));
  }
  if (model) for (const { key, band } of bandsFromPercentiles(percentiles, model)) planned.set(key, band);
  for (const band of planned.values()) BandSetSchema.parse(band);

  if (planned.size === 0) {
    // Nothing adopted: the live bands are untouched.
    console.log("no adopted extracts under data/raw/ — nothing to build");
    return;
  }

  if (values.check) {
    const drift = checkDrift(extracts, percentiles, model);
    if (drift.length > 0) {
      for (const d of drift) console.error(`drift: ${d}`);
      process.exit(1);
    }
    console.log(`band-build check OK: ${planned.size} cell(s) match their extracts`);
    return;
  }

  const wanted = values.role && values.location ? `${values.role}/${values.location}` : null;
  if (wanted && !planned.has(wanted)) {
    console.error(`no extracts for ${wanted}`);
    process.exit(1);
  }
  for (const [key, band] of [...planned].sort(([a], [b]) => a.localeCompare(b))) {
    if (wanted && key !== wanted) continue;
    writeBand(band);
  }
}

// Only run main when this script is executed directly, not when imported.
if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
