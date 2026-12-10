/**
 * BLS OEWS fetch: published annual wage percentiles for the four US states ->
 * raw extracts under data/raw/extracts/<location>/<role>/bls-oews-<year>.yaml,
 * plus the unmodified API responses under data/raw/api/ so every number can be
 * re-derived from what BLS returned.
 *
 * Source and terms (checked 2026-12-09):
 *   - Data: Occupational Employment and Wage Statistics (OEWS), May 2025
 *     estimates, via the BLS Public Data API v1 (no key, no scraping; bls.gov
 *     pages themselves refuse automated clients).
 *   - Terms: https://www.bls.gov/developers/termsOfService.htm - the data may be
 *     reused; cite the access date, state that "BLS.gov cannot vouch for the data
 *     or analyses derived from these data after the data have been retrieved from
 *     BLS.gov", do not modify the content and still cite it as BLS, and do not use
 *     the BLS logo. Every extract carries that notice.
 *   - Series id: OE U S <area 7> <industry 000000> <SOC 6> <datatype 2>, datatypes
 *     per https://download.bls.gov/pub/time.series/oe/oe.datatype:
 *     01 employment, 11/12/13/14/15 = annual P10/P25/median/P75/P90.
 *
 * OEWS describes whole occupations. It has no seniority levels. Mapping L2-L6 onto
 * an occupation's distribution is a method decision made in band-build, not here.
 *
 *   tsx scripts/bls-oews-fetch.ts [--dry-run] [--retrieved-on YYYY-MM-DD]
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { parseArgs } from "node:util";
import { stringify } from "yaml";
import { PercentileExtractSchema, type PercentileExtract } from "../src/data/rawSchema";
import type { LocationId, RoleId } from "../src/data/ids";

const ROOT = join(import.meta.dirname, "..");
export const BLS_API = "https://api.bls.gov/publicAPI/v1/timeseries/data/";
export const OEWS_YEAR = 2025;
/** OEWS estimates are for the May reference period. */
const REFERENCE_DATE = `${OEWS_YEAR}-05-01`;
/** API v1 allows 25 series per request. */
const BATCH = 25;

export const NOTICE =
  "BLS.gov cannot vouch for the data or analyses derived from these data after the data have been retrieved from BLS.gov.";

/** State area codes: FIPS state code + 00000. */
export const STATE_AREAS = {
  "us-ca": { area: "0600000", name: "California", page: "https://www.bls.gov/oes/current/oes_ca.htm" },
  "us-ny": { area: "3600000", name: "New York", page: "https://www.bls.gov/oes/current/oes_ny.htm" },
  "us-tx": { area: "4800000", name: "Texas", page: "https://www.bls.gov/oes/current/oes_tx.htm" },
  "us-wa": { area: "5300000", name: "Washington", page: "https://www.bls.gov/oes/current/oes_wa.htm" },
} as const satisfies Partial<Record<LocationId, { area: string; name: string; page: string }>>;
export type UsLocation = keyof typeof STATE_AREAS;

/**
 * Role -> the SOC 2018 occupation whose published wages stand for it. Only
 * Software Developers and Web and Digital Interface Designers are the role itself;
 * the rest are the nearest published occupation and are marked `proxy`, which the
 * band build treats as indirect data.
 */
export const OCCUPATIONS: Record<RoleId, { soc: string; code: string; title: string; match: "direct" | "proxy"; note?: string }> = {
  engineer: { soc: "151252", code: "15-1252", title: "Software Developers", match: "direct" },
  dataEngineer: {
    soc: "151243",
    code: "15-1243",
    title: "Database Architects",
    match: "proxy",
    note: "OEWS has no data-engineer occupation. Database Architects (design and build data warehouses and large relational databases) is the nearest; Data Scientists (15-2051) was the alternative.",
  },
  devOpsEngineer: {
    soc: "151244",
    code: "15-1244",
    title: "Network and Computer Systems Administrators",
    match: "proxy",
    note: "OEWS has no DevOps occupation. Network and Computer Systems Administrators (operate servers and systems) is the nearest; it is likely to read lower than DevOps pay in software companies.",
  },
  pm: {
    soc: "131082",
    code: "13-1082",
    title: "Project Management Specialists",
    match: "proxy",
    note: "OEWS has no product-manager occupation. Project Management Specialists coordinate projects, not products, and are likely to read lower than product management pay in software companies.",
  },
  designer: { soc: "151255", code: "15-1255", title: "Web and Digital Interface Designers", match: "direct" },
};

/** Datatype suffixes requested, in order. */
const DATATYPES = ["01", "11", "12", "13", "14", "15"] as const;

export function seriesId(area: string, soc: string, datatype: string): string {
  return `OEUS${area}000000${soc}${datatype}`;
}

export function seriesIdsFor(location: UsLocation, soc: string): string[] {
  return DATATYPES.map((dt) => seriesId(STATE_AREAS[location].area, soc, dt));
}

interface ApiResponse {
  status: string;
  message?: string[];
  Results: { series: Array<{ seriesID: string; data: Array<{ year: string; period: string; value: string }> }> };
}

/** Every series value as a number. Throws on anything BLS would have us guess at. */
export function parseResponses(responses: unknown[], year: number): Map<string, number> {
  const out = new Map<string, number>();
  for (const raw of responses) {
    const r = raw as ApiResponse;
    if (r.status !== "REQUEST_SUCCEEDED") {
      throw new Error(`BLS API status ${r.status}: ${(r.message ?? []).join("; ")}`);
    }
    for (const s of r.Results.series) {
      if (s.data.length === 0) throw new Error(`${s.seriesID}: no data returned`);
      if (s.data.length > 1) throw new Error(`${s.seriesID}: expected one annual data point, got ${s.data.length}`);
      const d = s.data[0]!;
      if (d.year !== String(year) || d.period !== "A01") {
        throw new Error(`${s.seriesID}: expected ${year} annual, got ${d.year} ${d.period}`);
      }
      // Suppressed and top-coded wages come back as symbols ("-", "*", "#", "239,200+").
      if (!/^\d+$/.test(d.value)) throw new Error(`${s.seriesID}: value "${d.value}" is not a number`);
      out.set(s.seriesID, Number(d.value));
    }
  }
  return out;
}

export function buildExtract(location: UsLocation, role: RoleId, values: Map<string, number>, retrievedOn: string): PercentileExtract {
  const occ = OCCUPATIONS[role];
  const state = STATE_AREAS[location];
  const ids = seriesIdsFor(location, occ.soc);
  const v = (dt: string): number => {
    const id = seriesId(state.area, occ.soc, dt);
    const x = values.get(id);
    if (x === undefined) throw new Error(`missing series ${id}`);
    return x;
  };
  return PercentileExtractSchema.parse({
    kind: "percentiles",
    source: {
      name: `BLS OEWS May ${OEWS_YEAR} — ${occ.title} (${occ.code}), ${state.name}`,
      url: state.page,
      asOf: REFERENCE_DATE,
      sample: `OEWS May ${OEWS_YEAR} estimates, ${state.name}, all industries, annual wages; employment ${v("01")}`,
      verified: true,
    },
    role,
    location,
    currency: "USD",
    occupation: {
      system: "SOC 2018",
      code: occ.code,
      title: occ.title,
      match: occ.match,
      ...(occ.note ? { note: occ.note } : {}),
    },
    unit: "annual",
    employment: v("01"),
    points: { p10: v("11"), p25: v("12"), p50: v("13"), p75: v("14"), p90: v("15") },
    retrieval: {
      method: "BLS Public Data API v1 (https://api.bls.gov/publicAPI/v1/timeseries/data/), annual series",
      seriesIds: ids,
      retrievedOn,
      notice: NOTICE,
    },
  });
}

/** Every (location, role) cell this script covers, in a stable order. */
export function cells(): Array<{ location: UsLocation; role: RoleId }> {
  const roles = Object.keys(OCCUPATIONS) as RoleId[];
  return (Object.keys(STATE_AREAS) as UsLocation[]).flatMap((location) => roles.map((role) => ({ location, role })));
}

export function allSeriesIds(): string[] {
  return cells().flatMap(({ location, role }) => seriesIdsFor(location, OCCUPATIONS[role].soc));
}

export function extractsFromResponses(responses: unknown[], retrievedOn: string): Array<{ path: string; extract: PercentileExtract }> {
  const values = parseResponses(responses, OEWS_YEAR);
  return cells().map(({ location, role }) => ({
    path: `data/raw/extracts/${location}/${role}/bls-oews-${OEWS_YEAR}.yaml`,
    extract: buildExtract(location, role, values, retrievedOn),
  }));
}

export function renderExtract(extract: PercentileExtract): string {
  return stringify(extract, { lineWidth: 0 });
}

export const RAW_API_PATH = (retrievedOn: string) => `data/raw/api/bls-oews-${OEWS_YEAR}-retrieved-${retrievedOn}.json`;

async function fetchAll(ids: string[]): Promise<unknown[]> {
  const responses: unknown[] = [];
  for (let i = 0; i < ids.length; i += BATCH) {
    const res = await fetch(BLS_API, {
      method: "POST",
      headers: { "Content-Type": "application/json", "User-Agent": "globalcomp-band-build" },
      body: JSON.stringify({ seriesid: ids.slice(i, i + BATCH), startyear: String(OEWS_YEAR), endyear: String(OEWS_YEAR) }),
    });
    if (!res.ok) throw new Error(`BLS API HTTP ${res.status}`);
    responses.push(await res.json());
  }
  return responses;
}

async function main(): Promise<void> {
  const { values } = parseArgs({ options: { "dry-run": { type: "boolean" }, "retrieved-on": { type: "string" } } });
  const retrievedOn = values["retrieved-on"] ?? new Date().toISOString().slice(0, 10);
  const ids = allSeriesIds();
  const responses = await fetchAll(ids);
  const built = extractsFromResponses(responses, retrievedOn);
  if (values["dry-run"]) {
    console.log(`fetched ${ids.length} series, would write ${built.length} extracts`);
    return;
  }
  const write = (rel: string, text: string) => {
    mkdirSync(dirname(join(ROOT, rel)), { recursive: true });
    writeFileSync(join(ROOT, rel), text);
    console.log(`wrote ${rel}`);
  };
  write(RAW_API_PATH(retrievedOn), JSON.stringify(responses, null, 2) + "\n");
  for (const { path, extract } of built) write(path, renderExtract(extract));
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
