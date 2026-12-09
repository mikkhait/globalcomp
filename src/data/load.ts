import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { basename, join, relative } from "node:path";
import { parse } from "yaml";
import type { z } from "zod";
import { LEVEL_IDS, LOCATION_IDS, ROLE_IDS, type BandKey, type LocationId } from "./ids";
import {
  BandSetSchema,
  ComponentRuleSetSchema,
  FxSnapshotSchema,
  LevelsContentSchema,
  LocationSchema,
  RolesContentSchema,
  TaxRuleSetSchema,
  type BandSet,
  type ComponentRuleSet,
  type Content,
  type FxSnapshot,
  type Location,
  type TaxRuleSet,
} from "./schema";

export interface Dataset {
  locations: Map<LocationId, Location>;
  rules: Map<LocationId, TaxRuleSet[]>;
  /** Component id -> its effective-dated rule sets. */
  componentRules: Map<string, ComponentRuleSet[]>;
  bands: Map<BandKey, BandSet>;
  /** Latest FX month. */
  fx: FxSnapshot;
  content: Content;
  warnings: string[];
}

export interface LoadOptions {
  /** Require every location and every role × location band. Default true. */
  requireComplete?: boolean;
}

export class DataError extends Error {
  constructor(
    public readonly file: string,
    message: string,
  ) {
    super(`${file}: ${message}`);
    this.name = "DataError";
  }
}

const yamlFiles = (dir: string): string[] =>
  existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith(".yaml")).sort() : [];
const subdirs = (dir: string): string[] =>
  existsSync(dir) ? readdirSync(dir).filter((f) => statSync(join(dir, f)).isDirectory()).sort() : [];

export function loadDataset(dir: string, opts: LoadOptions = {}): Dataset {
  const requireComplete = opts.requireComplete ?? true;
  const rel = (p: string) => relative(dir, p);

  function read<S extends z.ZodType>(path: string, schema: S): z.infer<S> {
    let doc: unknown;
    try {
      doc = parse(readFileSync(path, "utf8"));
    } catch (e) {
      throw new DataError(rel(path), `invalid YAML: ${(e as Error).message}`);
    }
    const result = schema.safeParse(doc);
    if (!result.success) {
      const issues = result.error.issues.map((i) => `${i.path.join(".") || "(root)"}: ${i.message}`).join("; ");
      throw new DataError(rel(path), issues);
    }
    return result.data;
  }

  // Locations
  const locations = new Map<LocationId, Location>();
  for (const f of yamlFiles(join(dir, "locations"))) {
    const path = join(dir, "locations", f);
    const loc = read(path, LocationSchema);
    if (loc.id !== basename(f, ".yaml")) throw new DataError(rel(path), `id "${loc.id}" does not match file name`);
    locations.set(loc.id, loc);
  }

  // Tax rule sets
  const rules = new Map<LocationId, TaxRuleSet[]>();
  for (const locDir of subdirs(join(dir, "tax")).filter((d) => d !== "components")) {
    for (const f of yamlFiles(join(dir, "tax", locDir))) {
      const path = join(dir, "tax", locDir, f);
      const rs = read(path, TaxRuleSetSchema);
      if (rs.location !== locDir) throw new DataError(rel(path), `location "${rs.location}" does not match directory`);
      if (!locations.has(rs.location)) throw new DataError(rel(path), `no location file for "${rs.location}"`);
      const list = rules.get(rs.location) ?? [];
      if (list.some((r) => r.effectiveFrom === rs.effectiveFrom)) {
        throw new DataError(rel(path), `duplicate effectiveFrom ${rs.effectiveFrom} for ${rs.location}`);
      }
      list.push(rs);
      rules.set(rs.location, list);
    }
  }

  // Component rule sets
  const componentRules = new Map<string, ComponentRuleSet[]>();
  for (const compDir of subdirs(join(dir, "tax", "components"))) {
    for (const f of yamlFiles(join(dir, "tax", "components", compDir))) {
      const path = join(dir, "tax", "components", compDir, f);
      const rs = read(path, ComponentRuleSetSchema);
      if (rs.component !== compDir) throw new DataError(rel(path), `component "${rs.component}" does not match directory`);
      if (rs.effectiveFrom !== basename(f, ".yaml")) throw new DataError(rel(path), `effectiveFrom ${rs.effectiveFrom} does not match file name`);
      const list = componentRules.get(compDir) ?? [];
      list.push(rs);
      componentRules.set(compDir, list);
    }
  }

  // Bands
  const bands = new Map<BandKey, BandSet>();
  const warnings: string[] = [];
  for (const roleDir of subdirs(join(dir, "bands"))) {
    for (const f of yamlFiles(join(dir, "bands", roleDir))) {
      const path = join(dir, "bands", roleDir, f);
      const band = read(path, BandSetSchema);
      if (band.role !== roleDir || band.location !== basename(f, ".yaml")) {
        throw new DataError(rel(path), `role/location "${band.role}/${band.location}" does not match path`);
      }
      if (!locations.has(band.location)) throw new DataError(rel(path), `no location file for "${band.location}"`);
      const key: BandKey = `${band.role}/${band.location}`;
      let prev: { level: string; p50: number } | undefined;
      for (const level of LEVEL_IDS) {
        const pts = band.levels[level];
        if (!(pts.p25 <= pts.p50 && pts.p50 <= pts.p75)) {
          throw new DataError(rel(path), `${level}: expected p25 <= p50 <= p75, got ${pts.p25}/${pts.p50}/${pts.p75}`);
        }
        if (prev && pts.p50 <= prev.p50) {
          // Design section 7: level-monotonic means L(n+1) P50 > L(n) P50, so an
          // equal P50 breaks the rule too. Unverified bands warn; every
          // band with a real source must satisfy it.
          const msg = `${key}: ${level} p50 not above ${prev.level}`;
          if (band.confidence === "unverified") warnings.push(msg);
          else throw new DataError(rel(path), msg);
        }
        prev = { level, p50: pts.p50 };
      }
      bands.set(key, band);
    }
  }

  // FX — latest month wins
  const fxFiles = yamlFiles(join(dir, "fx"));
  if (fxFiles.length === 0) throw new DataError("fx/", "no FX snapshot");
  let fx: FxSnapshot | undefined;
  for (const f of fxFiles) {
    const path = join(dir, "fx", f);
    const snap = read(path, FxSnapshotSchema);
    if (snap.month !== basename(f, ".yaml")) throw new DataError(rel(path), `month "${snap.month}" does not match file name`);
    if (!fx || snap.month > fx.month) fx = snap;
  }
  const fxFile = `fx/${fx!.month}.yaml`;

  // Content
  const content: Content = {
    levels: read(join(dir, "content", "levels.yaml"), LevelsContentSchema),
    roles: read(join(dir, "content", "roles.yaml"), RolesContentSchema),
  };

  // Cross-file checks
  for (const [id, loc] of locations) {
    if (loc.taxComponents) {
      if (rules.has(id)) throw new DataError(`tax/${id}/`, `location "${id}" has both taxComponents and a flat-rate rule set`);
      for (const c of loc.taxComponents) {
        if (!componentRules.has(c)) throw new DataError(`locations/${id}.yaml`, `unknown tax component "${c}"`);
      }
    } else if (!rules.has(id)) {
      throw new DataError(`tax/${id}/`, `location "${id}" has no tax rule set`);
    }
    for (const [model, spec] of Object.entries(loc.models ?? {})) {
      for (const c of spec.taxComponents) {
        if (!componentRules.has(c)) throw new DataError(`locations/${id}.yaml`, `model "${model}" uses unknown tax component "${c}"`);
      }
    }
  }
  if (requireComplete) {
    for (const id of LOCATION_IDS) {
      if (!locations.has(id)) throw new DataError(`locations/${id}.yaml`, `missing location "${id}"`);
    }
    for (const role of ROLE_IDS) {
      for (const id of LOCATION_IDS) {
        if (!bands.has(`${role}/${id}`)) throw new DataError(`bands/${role}/${id}.yaml`, `missing band "${role}/${id}"`);
      }
    }
  }
  const hasRate = (c: string) => c === "USD" || fx!.usdPerUnit[c] !== undefined;
  for (const loc of locations.values()) {
    for (const c of [loc.currency, loc.overhead.currency]) {
      if (!hasRate(c)) throw new DataError(fxFile, `no FX rate for ${c} (used by location ${loc.id})`);
    }
  }
  for (const [key, band] of bands) {
    if (!hasRate(band.currency)) throw new DataError(fxFile, `no FX rate for ${band.currency} (used by band ${key})`);
  }

  return { locations, rules, componentRules, bands, fx: fx!, content, warnings };
}
