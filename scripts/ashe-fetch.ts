/**
 * ONS ASHE fetch: published UK annual-pay percentiles -> a raw extract under
 * data/raw/extracts/uk/<role>/, plus the unmodified ONS workbook under data/raw/api/
 * so every number can be re-derived from what ONS published.
 *
 * Source and terms (dataset page read 2026-12-22):
 *   - Data: Annual Survey of Hours and Earnings (ASHE), Table 14 "Earnings and hours worked,
 *     occupation by four-digit SOC", 2026 provisional edition (released 2026-10-22),
 *     workbook "Table 14.7a Annual pay - Gross", sheet "Full-Time" (full-time employee
 *     jobs, UK, tax year ended 5 April 2026, SOC 2020 four-digit unit groups).
 *     Dataset page (the URL path says soc2010; the files are SOC 2020):
 *     https://www.ons.gov.uk/employmentandlabourmarket/peopleinwork/earningsandworkinghours/datasets/occupation4digitsoc2010ashetable14
 *   - Terms: ONS content is available under the Open Government Licence v3.0
 *     (https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/):
 *     acknowledge the source, link to the licence, do not suggest ONS endorses the use.
 *     Every extract carries that notice.
 *   - ONS suppresses an estimate whose coefficient of variation exceeds 20% (shown as "x").
 *     This script never fills a suppressed point in; the build throws instead.
 *
 * ASHE describes whole occupations. It has no seniority levels. Mapping L2-L6 onto an
 * occupation's distribution is a method decision made in band-build, not here.
 *
 *   tsx scripts/ashe-fetch.ts [--dry-run] [--retrieved-on YYYY-MM-DD] [--workbook <xlsx>]
 *
 * Without --workbook the 2026 provisional zip is downloaded from ons.gov.uk.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { parseArgs } from "node:util";
import { inflateRawSync } from "node:zlib";
import { stringify } from "yaml";
import { PercentileExtractSchema, type PercentileExtract } from "../src/data/rawSchema";
import type { RoleId } from "../src/data/ids";

const ROOT = join(import.meta.dirname, "..");

export const ASHE_YEAR = 2026;
export const ASHE_PAGE =
  "https://www.ons.gov.uk/employmentandlabourmarket/peopleinwork/earningsandworkinghours/datasets/occupation4digitsoc2010ashetable14";
export const ASHE_ZIP_URL =
  "https://www.ons.gov.uk/file?uri=/employmentandlabourmarket/peopleinwork/earningsandworkinghours/datasets/occupation4digitsoc2010ashetable14/2026provisional/ashetable142026provisional.zip";
/** The workbook inside the zip. ONS spells it with runs of spaces; keep it exactly. */
export const ASHE_WORKBOOK_NAME = "PROV - Occupation  SOC20 (4) Table 14.7a   Annual pay - Gross 2026.xlsx";
export const ASHE_SHEET = "Full-Time";
/** Annual estimates are for the tax year that ended on 5 April of the reference year. */
const REFERENCE_DATE = `${ASHE_YEAR}-04-05`;
const RELEASED = "2026-10-22";
const OGL = "https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/";

export const NOTICE =
  `Source: Office for National Statistics, Annual Survey of Hours and Earnings (ASHE) Table 14, ${ASHE_YEAR} provisional. ` +
  `Contains public sector information licensed under the Open Government Licence v3.0 (${OGL}). ` +
  "Adapted by GlobalComp (level bands are our slices of the occupation's distribution); not endorsed by the ONS.";

/**
 * Role -> the SOC 2020 four-digit unit group whose published pay stands for it.
 *
 * designer is deliberately absent. The direct unit group (2141 Web design professionals, where
 * UI/UX designers are coded) has P10, P75, P80 and P90 suppressed; the nearest group with a
 * spread (2142 Graphic and multimedia designers) has P90 suppressed. The level model needs
 * P87.5 and band-build refuses to extrapolate. dataEngineer / devOpsEngineer / pm have no ASHE
 * unit group at all (proxy roles stay on their legacy bands).
 */
export const OCCUPATIONS: Partial<Record<RoleId, { code: string; title: string; match: "direct" | "proxy" }>> = {
  engineer: { code: "2134", title: "Programmers and software development professionals", match: "direct" },
};

export type Cell = string | number | null;
export type Row = Cell[];

// --- zip / xlsx reading -------------------------------------------------------------------
// Just enough of the formats to read a stored ONS workbook without a dependency: a zip
// central directory, DEFLATE entries, and the sharedStrings + sheet XML of an xlsx.

/** Every entry of a zip archive, by name. */
export function readZip(buf: Buffer): Map<string, Buffer> {
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 22 - 0xffff); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new Error("not a zip archive (no end-of-central-directory record)");
  const count = buf.readUInt16LE(eocd + 10);
  let p = buf.readUInt32LE(eocd + 16);
  const out = new Map<string, Buffer>();
  for (let n = 0; n < count; n++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) throw new Error("zip central directory is corrupt");
    const method = buf.readUInt16LE(p + 10);
    const compSize = buf.readUInt32LE(p + 20);
    const nameLen = buf.readUInt16LE(p + 28);
    const extraLen = buf.readUInt16LE(p + 30);
    const commentLen = buf.readUInt16LE(p + 32);
    const localOffset = buf.readUInt32LE(p + 42);
    const name = buf.toString("utf8", p + 46, p + 46 + nameLen);
    if (buf.readUInt32LE(localOffset) !== 0x04034b50) throw new Error(`zip entry ${name}: bad local header`);
    const dataStart = localOffset + 30 + buf.readUInt16LE(localOffset + 26) + buf.readUInt16LE(localOffset + 28);
    const data = buf.subarray(dataStart, dataStart + compSize);
    if (method === 0) out.set(name, Buffer.from(data));
    else if (method === 8) out.set(name, inflateRawSync(data));
    else throw new Error(`zip entry ${name}: unsupported compression method ${method}`);
    p += 46 + nameLen + extraLen + commentLen;
  }
  return out;
}

const decodeXml = (s: string): string =>
  s
    .replace(/&#x([0-9a-fA-F]+);/g, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, "&");

function attr(tag: string, name: string): string | undefined {
  return new RegExp(`\\b${name}="([^"]*)"`).exec(tag)?.[1];
}

function sharedStrings(xml: string | undefined): string[] {
  if (!xml) return [];
  return [...xml.matchAll(/<si\b[^>]*>([\s\S]*?)<\/si>/g)].map((m) =>
    [...m[1]!.matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)].map((t) => decodeXml(t[1]!)).join(""),
  );
}

/** Column letters -> zero-based index ("A" -> 0, "AA" -> 26). */
function columnIndex(ref: string): number {
  let n = 0;
  for (const ch of /^[A-Z]+/.exec(ref)![0]) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n - 1;
}

/** Every row of one sheet of an xlsx, as arrays (empty cell = null; numbers stay numbers). */
export function readSheet(xlsx: Buffer, sheetName: string): Row[] {
  const files = readZip(xlsx);
  const text = (name: string): string | undefined => files.get(name)?.toString("utf8");
  const workbookXml = text("xl/workbook.xml");
  const relsXml = text("xl/_rels/workbook.xml.rels");
  if (!workbookXml || !relsXml) throw new Error("not an xlsx workbook (xl/workbook.xml missing)");

  const sheetTag = [...workbookXml.matchAll(/<sheet\b[^>]*\/?>/g)].map((m) => m[0]).find((t) => decodeXml(attr(t, "name") ?? "") === sheetName);
  if (!sheetTag) throw new Error(`sheet "${sheetName}" not found in the workbook`);
  const rid = attr(sheetTag, "r:id");
  const relTag = [...relsXml.matchAll(/<Relationship\b[^>]*\/?>/g)].map((m) => m[0]).find((t) => attr(t, "Id") === rid);
  const target = relTag && attr(relTag, "Target");
  if (!target) throw new Error(`sheet "${sheetName}": no relationship ${rid}`);
  const sheetXml = text(target.startsWith("/") ? target.slice(1) : `xl/${target}`);
  if (!sheetXml) throw new Error(`sheet "${sheetName}": part ${target} missing`);

  const strings = sharedStrings(text("xl/sharedStrings.xml"));
  const rows: Row[] = [];
  for (const rowMatch of sheetXml.matchAll(/<row\b([^>]*)>([\s\S]*?)<\/row>/g)) {
    const rowNo = Number(attr(rowMatch[1]!, "r"));
    if (!Number.isInteger(rowNo) || rowNo < 1) throw new Error("row without a number");
    const row: Row = [];
    for (const c of rowMatch[2]!.matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const ref = attr(c[1]!, "r");
      if (!ref) throw new Error("cell without a reference");
      const type = attr(c[1]!, "t");
      const v = /<v>([\s\S]*?)<\/v>/.exec(c[2] ?? "")?.[1];
      let value: Cell = null;
      if (type === "inlineStr") value = [...(c[2] ?? "").matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/g)].map((t) => decodeXml(t[1]!)).join("");
      else if (v !== undefined && type === "s") value = strings[Number(v)] ?? null;
      else if (v !== undefined && (type === "str" || type === "e")) value = decodeXml(v);
      else if (v !== undefined) value = Number(v);
      row[columnIndex(ref)] = value;
    }
    for (let i = 0; i < row.length; i++) row[i] ??= null;
    rows[rowNo - 1] = row;
  }
  for (let i = 0; i < rows.length; i++) rows[i] ??= [];
  return rows;
}

// --- ASHE table 14.7a ---------------------------------------------------------------------

/** Header labels of the percentile columns, in column order starting at index 7. */
const PERCENTILE_HEADER = [10, 20, 25, 30, 40, 60, 70, 75, 80, 90];
/** Column indices of the points the extract keeps (the median is its own column, index 3). */
export const ASHE_PERCENTILE_COLUMNS = { 10: 7, 25: 9, 75: 14, 90: 16 } as const;
const MEDIAN_COLUMN = 3;
const JOBS_COLUMN = 2;

/** The unique row for a four-digit unit group. ONS writes codes with a leading apostrophe. */
export function rowForOccupation(rows: Row[], code: string): Row {
  const hits = rows.filter((r) => r[1] === `'${code}`);
  if (hits.length === 0) throw new Error(`SOC ${code} not found in the sheet`);
  if (hits.length > 1) throw new Error(`SOC ${code} appears in more than one row`);
  return hits[0]!;
}

function checkTable(rows: Row[]): void {
  const title = String(rows[0]?.[0] ?? "");
  const m = /^Table 14 \.7a\s+Annual pay - Gross \(£\) - For full-time employee jobs\w*: United Kingdom (\d{4})$/.exec(title);
  if (!m) throw new Error(`unexpected table title "${title}": expected Table 14.7a annual gross pay for full-time employee jobs, UK`);
  if (Number(m[1]) !== ASHE_YEAR) throw new Error(`table title says ${m[1]}, expected ${ASHE_YEAR}`);
  const header = rows.find((r) => r[0] === "Description" && r[1] === "Code");
  const labels = header?.slice(7, 7 + PERCENTILE_HEADER.length);
  if (!header || header[MEDIAN_COLUMN] !== "Median" || JSON.stringify(labels) !== JSON.stringify(PERCENTILE_HEADER)) {
    throw new Error(`unexpected column header: percentile columns must be Median, then ${PERCENTILE_HEADER.join(", ")}`);
  }
}

function wage(row: Row, col: number, what: string, code: string): number {
  const v = row[col];
  if (typeof v !== "number") {
    throw new Error(`SOC ${code} ${what}: value ${JSON.stringify(v)} is not a number (ONS suppresses estimates with CV > 20%; refusing to fill it in)`);
  }
  return Math.round(v);
}

/** Percentile extract for one role from the "Full-Time" sheet rows of Table 14.7a. */
export function buildExtract(rows: Row[], role: RoleId, retrievedOn: string): PercentileExtract {
  const occ = OCCUPATIONS[role];
  if (!occ) throw new Error(`${role}: no ASHE unit group registered for this role (see OCCUPATIONS in scripts/ashe-fetch.ts)`);
  checkTable(rows);
  const row = rowForOccupation(rows, occ.code);
  const jobsThousand = row[JOBS_COLUMN];
  if (typeof jobsThousand !== "number") throw new Error(`SOC ${occ.code}: job count ${JSON.stringify(jobsThousand)} is not a number`);
  const p = (q: 10 | 25 | 75 | 90) => wage(row, ASHE_PERCENTILE_COLUMNS[q], `P${q}`, occ.code);
  return PercentileExtractSchema.parse({
    kind: "percentiles",
    source: {
      name: `ONS ASHE ${ASHE_YEAR} provisional, Table 14.7a annual gross pay — ${occ.title} (SOC 2020 ${occ.code}), full-time employees, UK`,
      url: ASHE_PAGE,
      asOf: REFERENCE_DATE,
      verified: true,
      sample:
        `ASHE ${ASHE_YEAR} provisional (released ${RELEASED}), full-time employee jobs, United Kingdom, tax year ended 5 April ${ASHE_YEAR}, ` +
        `employees on adult rates in the same job for more than a year; annual gross pay rounded to whole pounds; indicative job count ${jobsThousand} thousand`,
    },
    role,
    location: "uk",
    currency: "GBP",
    occupation: { system: "SOC 2020", code: occ.code, title: occ.title, match: occ.match },
    unit: "annual",
    employment: jobsThousand * 1000,
    points: {
      p10: p(10),
      p25: p(25),
      p50: wage(row, MEDIAN_COLUMN, "median", occ.code),
      p75: p(75),
      p90: p(90),
    },
    retrieval: {
      method: `ONS dataset download (${ASHE_ZIP_URL.split("/").pop()}), workbook "${ASHE_WORKBOOK_NAME}", sheet "${ASHE_SHEET}"; stored unmodified under data/raw/api/`,
      seriesIds: [`ASHE Table 14.7a / sheet ${ASHE_SHEET} / SOC 2020 unit group ${occ.code}`],
      retrievedOn,
      notice: NOTICE,
    },
  });
}

/** Every extract this script covers, in a stable order, from the raw workbook bytes. */
export function extractsFromWorkbook(xlsx: Buffer, retrievedOn: string): Array<{ path: string; extract: PercentileExtract }> {
  const rows = readSheet(xlsx, ASHE_SHEET);
  return (Object.keys(OCCUPATIONS) as RoleId[]).map((role) => ({
    path: `data/raw/extracts/uk/${role}/ons-ashe-${ASHE_YEAR}.yaml`,
    extract: buildExtract(rows, role, retrievedOn),
  }));
}

export function renderExtract(extract: PercentileExtract): string {
  return stringify(extract, { lineWidth: 0 });
}

export const RAW_API_PATH = (retrievedOn: string) => `data/raw/api/ons-ashe-table14-7a-${ASHE_YEAR}-provisional-retrieved-${retrievedOn}.xlsx`;

async function download(): Promise<Buffer> {
  const res = await fetch(ASHE_ZIP_URL, { headers: { "User-Agent": "globalcomp-band-build" } });
  if (!res.ok) throw new Error(`ONS download HTTP ${res.status}`);
  const entry = readZip(Buffer.from(await res.arrayBuffer())).get(ASHE_WORKBOOK_NAME);
  if (!entry) throw new Error(`"${ASHE_WORKBOOK_NAME}" not found in the ONS zip`);
  return entry;
}

async function main(): Promise<void> {
  const { values } = parseArgs({
    options: { "dry-run": { type: "boolean" }, "retrieved-on": { type: "string" }, workbook: { type: "string" } },
  });
  const retrievedOn = values["retrieved-on"] ?? new Date().toISOString().slice(0, 10);
  const xlsx = values.workbook ? readFileSync(values.workbook) : await download();
  const built = extractsFromWorkbook(xlsx, retrievedOn);
  if (values["dry-run"]) {
    console.log(`read ${ASHE_SHEET} sheet, would write ${built.length} extract(s)`);
    return;
  }
  const write = (rel: string, data: string | Buffer) => {
    mkdirSync(dirname(join(ROOT, rel)), { recursive: true });
    writeFileSync(join(ROOT, rel), data);
    console.log(`wrote ${rel}`);
  };
  write(RAW_API_PATH(retrievedOn), xlsx);
  for (const { path, extract } of built) write(path, renderExtract(extract));
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
