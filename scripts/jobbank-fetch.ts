/**
 * ESDC Job Bank wages -> annual percentile extracts for ca-bc engineer and designer.
 *
 * Why this route: Statistics Canada's own LFS tables publish no wage distribution
 * for a detailed occupation in a province (checked 2026-12-25: table 14-10-0417-01
 * gives only an average and a median for broad occupation groups, and 14-10-0413-01
 * publishes wage bins for Canada as a whole, not for British Columbia).
 * The Job Bank publishes hourly wage percentiles per NOC unit group and region, and
 * ESDC publishes the same data as open data.
 *
 * The Job Bank publishes hourly wages for these two occupations (no annual wage, per
 * its own wage-methodology page). Its hourly rate is the annual earnings estimate
 * divided by an estimate of the annual usual hours (52 weeks x usual weekly hours),
 * so the inverse conversion uses the hours Statistics Canada publishes for the same
 * province and the same occupation group: table 14-10-0408-01, "average usual hours
 * (main job)", British Columbia, occupation group [212] - 38.7 h in 2024 and 38.5 h
 * in 2025 (vector v1481235964), pooled to 38.6 h because the wage estimate pools the
 * 2024 and 2025 labour force survey. The hours are published for a broad group that
 * contains both unit groups, so the factor is an approximation for either one.
 *
 * Sources and terms (checked 2026-12-25):
 *   - Data: Employment and Social Development Canada, "Wages" (Job Bank wage data),
 *     dataset adad580f-76b0-4502-bd05-20c125de9116 on open.canada.ca, 2026 edition
 *     (resource d40ef986-af07-4682-8f7f-43f019a6e588). Licence: Open Government
 *     Licence - Canada (https://open.canada.ca/en/open-government-licence-canada).
 *     The estimates are derived from the Statistics Canada Labour Force Survey.
 *   - Employment: Employment and Social Development Canada, "3-Year Employment
 *     Outlooks - NOC 2021", 2026-2028 edition (resource
 *     a56b300c-ac86-44b3-ad83-a4c2ea989a50), same licence.
 *   - Hours: Statistics Canada, table 14-10-0408-01, vector v1481235964, read from
 *     the table's bulk CSV download. Statistics Canada Open Licence
 *     (https://www.statcan.gc.ca/en/terms-conditions/open-licence).
 *
 * The unmodified API response (wages) and the unmodified outlooks workbook are stored
 * under data/raw/api/, so every number here can be re-derived from what the publishers
 * returned. The hours are the verbatim rows of one StatCan vector, taken from the
 * table's bulk CSV zip; the zip's URL and sha256 are recorded with them so the
 * original file can be fetched and diffed. The jobbank.gc.ca website is not used as a
 * source (its terms were not confirmed); it was read only to check the published
 * meaning of low, median and high wages (the 10th, 50th and 90th percentiles, per the
 * Job Bank wage-methodology page, modified 2026-11-18).
 *
 * The Job Bank publishes no seniority levels. Mapping L2-L6 onto an occupation's
 * distribution is a method decision made in band-build, not here.
 *
 *   tsx scripts/jobbank-fetch.ts [--dry-run] [--retrieved-on YYYY-MM-DD]
 *        [--outlook-xlsx <path>]   reuse an already downloaded outlooks workbook
 */
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { parseArgs } from "node:util";
import { stringify } from "yaml";
import { PercentileExtractSchema, type PercentileExtract } from "../src/data/rawSchema";
import type { RoleId } from "../src/data/ids";
import { readSheet, readZip } from "./ashe-fetch";

const ROOT = join(import.meta.dirname, "..");

export const CKAN_API = "https://open.canada.ca/data/api/action/datastore_search";
export const WAGES_DATASET = "adad580f-76b0-4502-bd05-20c125de9116";
export const WAGES_RESOURCE = "d40ef986-af07-4682-8f7f-43f019a6e588";
export const WAGES_PAGE = `https://open.canada.ca/data/en/dataset/${WAGES_DATASET}`;
export const OUTLOOK_RESOURCE = "a56b300c-ac86-44b3-ad83-a4c2ea989a50";
export const OUTLOOK_PAGE = "https://open.canada.ca/data/en/dataset/b0e112e9-cf53-4e79-8838-23cd98debe5b";
export const OUTLOOK_URL = `https://open.canada.ca/data/dataset/b0e112e9-cf53-4e79-8838-23cd98debe5b/resource/${OUTLOOK_RESOURCE}/download/20262028_outlook_n21_en_261214.xlsx`;
export const LFS_TABLE = 14100408;
export const LFS_TABLE_TITLE = "14-10-0408-01";
export const LFS_HOURS_ZIP = "https://www150.statcan.gc.ca/n1/tbl/csv/14100408-eng.zip";
export const HOURS_VECTOR = 1481235964;
export const HOURS_VECTOR_ID = `v${HOURS_VECTOR}`;
export const HOURS_COORDINATE = "11.10.17.1";
/** Weeks in a year, as the Job Bank's own hourly-wage conversion uses. */
const WEEKS = 52;

export const NOTICE =
  "Contains information licensed under the Open Government Licence – Canada " +
  "(https://open.canada.ca/en/open-government-licence-canada). " +
  "Source: Employment and Social Development Canada, Job Bank wage data (derived from the Statistics Canada " +
  "Labour Force Survey, 2024-2025) and Employment Outlooks; adapted from Statistics Canada, Labour Force Survey, " +
  "2024-2025. This does not constitute an endorsement by Statistics Canada of this product. " +
  "Adapted by GlobalComp (hourly wage percentiles converted to annual, and level bands are our slices of the " +
  "occupation's distribution); not endorsed by Employment and Social Development Canada or Statistics Canada.";

/**
 * Role -> the NOC unit group whose published wages stand for it. Codes and titles are
 * reproduced as the source files publish them.
 *
 * engineer and designer are the roles themselves. The Statistics Canada SOC 2018 ->
 * NOC 2016 -> NOC 2021 concordance maps the two US occupations this repo already uses
 * for these roles onto these unit groups: 15-1252 Software Developers -> 2173 ->
 * 21231, and 15-1255 Web and Digital Interface Designers -> 2175 -> 21233.
 */
export const OCCUPATIONS: Partial<Record<RoleId, { code: string; title: string; match: "direct" | "proxy"; note?: string }>> = {
  engineer: {
    code: "21231",
    title: "Software engineers and designers",
    match: "direct",
    note:
      "The Statistics Canada SOC 2018 -> NOC 2021 concordance maps 15-1252 Software Developers, the occupation " +
      "the US bands use, to this unit group. It also covers software architects, DevOps and site-reliability " +
      "engineers and software testing engineers.",
  },
  designer: {
    code: "21233",
    title: "Web designers",
    match: "direct",
    note:
      "The Statistics Canada SOC 2018 -> NOC 2021 concordance maps 15-1255 Web and Digital Interface Designers, " +
      "the occupation the US bands use, to this unit group (and to 21234 Web developers and programmers, the " +
      "programming half of that occupation). 52120 Graphic designers and illustrators covers part of the same market.",
  },
};

// --- fetching ---------------------------------------------------------------------------------

/** The open.canada.ca file host rejects clients that do not look like a browser. */
const BROWSER_HEADERS = {
  "User-Agent":
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36",
  Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
  "Accept-Language": "en-CA,en;q=0.9",
};

async function fetchJson(url: string): Promise<unknown> {
  const res = await fetch(url, { headers: { "User-Agent": "globalcomp-band-build" } });
  if (!res.ok) throw new Error(`${url} HTTP ${res.status}`);
  return res.json();
}

async function fetchBinary(url: string, referer?: string): Promise<Buffer> {
  const headers: Record<string, string> = { ...BROWSER_HEADERS };
  // The Statistics Canada file host answers a Referer with a rejection page, so the
  // referer is only sent to the open.canada.ca host, which needs it.
  if (referer) headers["Referer"] = referer;
  const res = await fetch(url, { headers });
  if (!res.ok) throw new Error(`${url} HTTP ${res.status}`);
  const buffer = Buffer.from(await res.arrayBuffer());
  if (buffer.subarray(0, 2).toString("latin1") === "PK") return buffer;
  throw new Error(`${url} did not return a zip archive (${buffer.length} bytes, starts "${buffer.subarray(0, 40).toString("utf8")}")`);
}

/** The two British Columbia province rows this slice needs. */
export function wagesQuery(): string {
  const filters = { prov: "BC", ER_Code_Code_RE: "ER59", NOC_CNP: ["NOC_21231", "NOC_21233"] };
  const params = new URLSearchParams({
    resource_id: WAGES_RESOURCE,
    filters: JSON.stringify(filters),
    limit: "100",
  });
  return `${CKAN_API}?${params.toString()}`;
}

// --- reading the stored responses --------------------------------------------------------------

interface WageRow {
  NOC_CNP: string;
  NOC_Title_eng: string;
  prov: string;
  ER_Code_Code_RE: string;
  ER_Name: string;
  Low_Wage_Salaire_Minium: string | number;
  Quartile1_Wage_Salaire_Quartile1: string | number;
  Median_Wage_Salaire_Median: string | number;
  Quartile3_Wage_Salaire_Quartile3: string | number;
  High_Wage_Salaire_Maximal: string | number;
  Source2026_NHQ: string;
  Data_Source_E: string;
  Reference_Period: string;
  Annual_Wage_Flag_Salaire_annuel: string | number;
  Wage_Comment_E: string | null;
}

/** The province row for one unit group, checked to be the hourly Labour Force Survey estimate. */
export function wageRow(records: unknown[], code: string): WageRow {
  const rows = (records as WageRow[]).filter(
    (r) => r.NOC_CNP === `NOC_${code}` && r.prov === "BC" && r.ER_Code_Code_RE === "ER59",
  );
  if (rows.length !== 1) throw new Error(`NOC ${code}: expected one British Columbia province row, found ${rows.length}`);
  const row = rows[0]!;
  if (Number(row.Annual_Wage_Flag_Salaire_annuel) !== 0) {
    throw new Error(`NOC ${code}: the Job Bank published an annual wage here; the hourly conversion must not be applied`);
  }
  if ((row.Wage_Comment_E ?? "").trim() !== "") {
    throw new Error(`NOC ${code}: the Job Bank published a caveat on this row (${row.Wage_Comment_E}); refusing to build on it`);
  }
  if (!String(row.Data_Source_E ?? "").includes("Labour Force Survey")) {
    throw new Error(`NOC ${code}: expected a Labour Force Survey row, got "${row.Data_Source_E}"`);
  }
  return row;
}

function hourly(row: WageRow, field: keyof WageRow, what: string): number {
  const raw = row[field];
  if (typeof raw === "number" && Number.isFinite(raw)) return raw;
  const text = String(raw ?? "");
  if (!/^\d+(\.\d+)?$/.test(text)) throw new Error(`NOC ${row.NOC_CNP} ${what}: "${text}" is not a number`);
  return Number(text);
}

/** The first object in a JSON tree that has every named key. */
function deepFind(node: unknown, keys: string[]): Record<string, unknown> | null {
  if (Array.isArray(node)) {
    for (const item of node) {
      const hit = deepFind(item, keys);
      if (hit) return hit;
    }
    return null;
  }
  if (!node || typeof node !== "object") return null;
  const record = node as Record<string, unknown>;
  if (keys.every((k) => k in record)) return record;
  for (const value of Object.values(record)) {
    const hit = deepFind(value, keys);
    if (hit) return hit;
  }
  return null;
}

// --- the hours vector (Statistics Canada table 14-10-0408-01) -----------------------------------

export interface HoursRow {
  refDate: string;
  value: number;
  status: string;
  decimals: number;
}

export interface HoursResponse {
  source: {
    table: string;
    productId: number;
    vector: string;
    coordinate: string;
    measure: string;
    geo: string;
    occupation: string;
    uom: string;
    downloadUrl: string;
    zipSha256: string;
    retrievedOn: string;
  };
  rows: HoursRow[];
}

/** Split one CSV line, honouring quoted fields. */
function csvCells(line: string): string[] {
  const cells: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]!;
    if (quoted) {
      if (ch === '"') {
        if (line[i + 1] === '"') {
          cell += '"';
          i++;
        } else quoted = false;
      } else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") {
      cells.push(cell);
      cell = "";
    } else cell += ch;
  }
  cells.push(cell);
  return cells;
}

/** The rows of one vector, read out of the table's bulk CSV. */
export function hoursRowsFromCsv(csv: string): { rows: HoursRow[]; measure: string; geo: string; occupation: string; uom: string } {
  const lines = csv.split("\n");
  const header = csvCells(lines[0]!.replace(/^﻿/, ""));
  const index = Object.fromEntries(header.map((name, i) => [name, i]));
  const rows: HoursRow[] = [];
  let measure = "";
  let geo = "";
  let occupation = "";
  let uom = "";
  for (const line of lines.slice(1)) {
    if (!line.includes(`"${HOURS_VECTOR_ID}"`)) continue;
    const cells = csvCells(line);
    rows.push({
      refDate: cells[index["REF_DATE"]!] ?? "",
      value: Number(cells[index["VALUE"]!]),
      status: cells[index["STATUS"]!] ?? "",
      decimals: Number(cells[index["DECIMALS"]!] ?? 1),
    });
    measure = cells[index["Usual hours worked"]!] ?? measure;
    geo = cells[index["GEO"]!] ?? geo;
    occupation = cells[index["National Occupational Classification (NOC)"]!] ?? occupation;
    uom = cells[index["UOM"]!] ?? uom;
  }
  if (rows.length === 0) throw new Error(`no rows for vector ${HOURS_VECTOR_ID} in the CSV`);
  return { rows, measure, geo, occupation, uom };
}

/** Average usual hours (main job) per year, from the stored vector rows. */
export function usualHours(hours: HoursResponse): Map<string, number> {
  const out = new Map<string, number>();
  for (const row of hours.rows) {
    if (row.status !== "" && row.status !== "0") continue;
    out.set(row.refDate.slice(0, 4), row.value);
  }
  if (out.size === 0) throw new Error("the stored hours rows are all suppressed");
  return out;
}

/** Every sheet name in a workbook, in order. */
export function sheetNames(workbook: Buffer): string[] {
  const xml = readZip(workbook).get("xl/workbook.xml")?.toString("utf8") ?? "";
  return [...xml.matchAll(/<sheet\b[^>]*\bname="([^"]*)"/g)].map((m) => m[1]!);
}

/** Employment in British Columbia for one unit group, from the outlooks workbook. */
export function outlookEmployment(workbook: Buffer, code: string): number {
  const names = sheetNames(workbook);
  const sheet = names.find((n) => n.startsWith("20262028")) ?? names[0];
  if (!sheet) throw new Error("the outlooks workbook has no sheet");
  const rows = readSheet(workbook, sheet);
  const hits = rows.filter(
    (r) => String(r[0]) === `NOC_${code}` && String(r[5]) === "BC" && String(r[6]).trim() === "5900",
  );
  if (hits.length !== 1) throw new Error(`NOC ${code}: expected one British Columbia row in the outlooks, found ${hits.length}`);
  const text = String(hits[0]![3] ?? "");
  const match = /Approximately ([\d,]+) people (?:work|worked) in this occupation/.exec(text);
  if (!match) throw new Error(`NOC ${code}: no employment figure in the outlooks row`);
  return Number(match[1]!.replace(/,/g, ""));
}

// --- the extracts ------------------------------------------------------------------------------

export interface RawInputs {
  wages: unknown;
  hours: HoursResponse;
  outlooks: Buffer;
}

/**
 * The annual hours factor: the Job Bank's own conversion uses 52 weeks x usual weekly
 * hours, so the inverse multiplies by 52 x the hours Statistics Canada publishes for the
 * same province and occupation group. The wage estimate pools the 2024 and 2025 labour
 * force survey, so the two published years are averaged.
 */
export function annualHoursFactor(hours: Map<string, number>): { factor: number; pooledHours: number; detail: string } {
  const y2024 = hours.get("2024");
  const y2025 = hours.get("2025");
  if (y2024 === undefined || y2025 === undefined) {
    throw new Error(`hours missing for 2024/2025 (have ${[...hours.keys()].join(",")})`);
  }
  if (!(y2024 > 20 && y2024 < 60 && y2025 > 20 && y2025 < 60)) {
    throw new Error(`hours out of range for usual main-job hours: ${y2024}, ${y2025}`);
  }
  const pooledHours = Math.round(((y2024 + y2025) / 2) * 10) / 10;
  const factor = Math.round(WEEKS * pooledHours * 10) / 10;
  return { factor, pooledHours, detail: `${y2024} (2024) and ${y2025} (2025)` };
}

export function buildExtracts(raw: RawInputs, retrievedOn: string): Array<{ path: string; extract: PercentileExtract }> {
  const records = deepFind(raw.wages, ["records"])?.records;
  if (!Array.isArray(records)) throw new Error("no records in the stored wages response");
  if (raw.hours.source.coordinate !== HOURS_COORDINATE) {
    throw new Error(`hours vector is at ${raw.hours.source.coordinate}, expected ${HOURS_COORDINATE}`);
  }
  if (raw.hours.source.productId !== LFS_TABLE) {
    throw new Error(`hours response is for product ${raw.hours.source.productId}, expected ${LFS_TABLE}`);
  }
  if (raw.hours.source.geo !== "British Columbia") {
    throw new Error(`hours vector is for ${raw.hours.source.geo}, expected British Columbia`);
  }
  const { factor, pooledHours, detail } = annualHoursFactor(usualHours(raw.hours));
  const annual = (value: number): number => Math.round(value * factor);

  const out: Array<{ path: string; extract: PercentileExtract }> = [];
  for (const role of Object.keys(OCCUPATIONS) as RoleId[]) {
    const occupation = OCCUPATIONS[role]!;
    const row = wageRow(records, occupation.code);
    const employment = outlookEmployment(raw.outlooks, occupation.code);
    const points = {
      p10: annual(hourly(row, "Low_Wage_Salaire_Minium", "low wage")),
      p25: annual(hourly(row, "Quartile1_Wage_Salaire_Quartile1", "quartile 1")),
      p50: annual(hourly(row, "Median_Wage_Salaire_Median", "median")),
      p75: annual(hourly(row, "Quartile3_Wage_Salaire_Quartile3", "quartile 3")),
      p90: annual(hourly(row, "High_Wage_Salaire_Maximal", "high wage")),
    };
    const extract = PercentileExtractSchema.parse({
      kind: "percentiles",
      source: {
        name: `ESDC Job Bank wages 2026 — ${occupation.title} (NOC ${occupation.code}), British Columbia`,
        url: WAGES_PAGE,
        asOf: "2025-12-31",
        verified: true,
        sample:
          `Job Bank hourly wage percentiles for NOC ${occupation.code} in British Columbia ` +
          `(${row.Data_Source_E}, reference period ${row.Reference_Period}); the published low and high wage are the ` +
          `10th and 90th percentiles in most cases, and the published quartiles are the 25th and 75th; converted to ` +
          `annual at ${WEEKS} weeks x ${pooledHours} hours per week (Statistics Canada table ${LFS_TABLE_TITLE}, average ` +
          `usual main-job hours, British Columbia, occupation group [212]: ${detail}, pooled); employment ` +
          `${employment} (Employment and Social Development Canada, 3-Year Employment Outlooks 2026-2028, British Columbia)`,
      },
      role,
      location: "ca-bc",
      currency: "CAD",
      occupation: {
        system: "NOC",
        code: occupation.code,
        title: occupation.title,
        match: occupation.match,
        ...(occupation.note ? { note: occupation.note } : {}),
      },
      unit: "annual",
      employment,
      points,
      retrieval: {
        method:
          `open.canada.ca CKAN DataStore API (${CKAN_API}, resource ${WAGES_RESOURCE}), ` +
          `prov=BC ER_Code_Code_RE=ER59 NOC_CNP=NOC_21231/NOC_21233; ` +
          `employment from the 3-Year Employment Outlooks workbook (${OUTLOOK_URL}); ` +
          `annual hours factor from Statistics Canada table ${LFS_TABLE_TITLE} (product ${LFS_TABLE}, vector ` +
          `${HOURS_VECTOR_ID}, coordinate ${HOURS_COORDINATE}), read from the table's bulk CSV download ` +
          `(${LFS_HOURS_ZIP}); stored unmodified under data/raw/api/`,
        seriesIds: [
          `Job Bank Wages 2026 / prov=BC / ER_Code_Code_RE=ER59 / NOC_CNP=NOC_${occupation.code}`,
          `ESDC Employment Outlooks 2026-2028 / NOC_${occupation.code} / British Columbia`,
          `Statistics Canada ${LFS_TABLE_TITLE} / vector ${HOURS_VECTOR_ID} / ${HOURS_COORDINATE}`,
        ],
        retrievedOn,
        notice: NOTICE,
      },
    });
    out.push({ path: `data/raw/extracts/ca-bc/${role}/jobbank-wages-2026.yaml`, extract });
  }
  return out;
}

export function renderExtract(extract: PercentileExtract): string {
  return stringify(extract, { lineWidth: 0 });
}

export const WAGES_RAW_PATH = (retrievedOn: string) => `data/raw/api/esdc-jobbank-wages-2026-retrieved-${retrievedOn}.json`;
export const OUTLOOK_RAW_PATH = (retrievedOn: string) => `data/raw/api/esdc-employment-outlooks-2026-2028-retrieved-${retrievedOn}.xlsx`;
export const LFS_HOURS_RAW_PATH = (retrievedOn: string) => `data/raw/api/statcan-lfs-14100408-usual-hours-bc-retrieved-${retrievedOn}.json`;

async function fetchOutlookWorkbook(): Promise<Buffer> {
  return fetchBinary(OUTLOOK_URL, OUTLOOK_PAGE);
}

async function main(): Promise<void> {
  const { values } = parseArgs({
    options: { "dry-run": { type: "boolean" }, "retrieved-on": { type: "string" }, "outlook-xlsx": { type: "string" } },
  });
  const retrievedOn = values["retrieved-on"] ?? new Date().toISOString().slice(0, 10);

  const wages = await fetchJson(wagesQuery());
  const hoursZip = await fetchBinary(LFS_HOURS_ZIP);
  const zipSha256 = createHash("sha256").update(hoursZip).digest("hex");
  const csv = readZip(hoursZip).get(`${LFS_TABLE}.csv`)?.toString("utf8") ?? "";
  if (!csv) throw new Error(`no ${LFS_TABLE}.csv inside ${LFS_HOURS_ZIP}`);
  const parsed = hoursRowsFromCsv(csv);
  const hours: HoursResponse = {
    source: {
      table: LFS_TABLE_TITLE,
      productId: LFS_TABLE,
      vector: HOURS_VECTOR_ID,
      coordinate: HOURS_COORDINATE,
      measure: parsed.measure,
      geo: parsed.geo,
      occupation: parsed.occupation,
      uom: parsed.uom,
      downloadUrl: LFS_HOURS_ZIP,
      zipSha256,
      retrievedOn,
    },
    rows: parsed.rows,
  };
  const outlooks = values["outlook-xlsx"] ? readFileSync(values["outlook-xlsx"]) : await fetchOutlookWorkbook();

  const built = buildExtracts({ wages, hours, outlooks }, retrievedOn);
  for (const { path, extract } of built) {
    console.log(
      `${path}: NOC ${extract.occupation.code} ${extract.occupation.title} -> ` +
        `p10 ${extract.points.p10} p25 ${extract.points.p25} p50 ${extract.points.p50} ` +
        `p75 ${extract.points.p75} p90 ${extract.points.p90} CAD, employment ${extract.employment}`,
    );
  }
  if (values["dry-run"]) {
    console.log(`would write ${built.length} extract(s)`);
    return;
  }
  const write = (rel: string, data: string | Buffer) => {
    mkdirSync(dirname(join(ROOT, rel)), { recursive: true });
    writeFileSync(join(ROOT, rel), data);
    console.log(`wrote ${rel}`);
  };
  write(WAGES_RAW_PATH(retrievedOn), JSON.stringify(wages, null, 2) + "\n");
  write(LFS_HOURS_RAW_PATH(retrievedOn), JSON.stringify(hours, null, 2) + "\n");
  write(OUTLOOK_RAW_PATH(retrievedOn), outlooks);
  for (const { path, extract } of built) write(path, renderExtract(extract));
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
