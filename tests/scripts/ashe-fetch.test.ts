/**
 * ONS ASHE fetch: reading the published workbook and building the UK percentile extract.
 *
 * Expected values come from ONS "Earnings and hours worked, occupation by four-digit SOC:
 * ASHE Table 14", 2026 provisional edition (released 2026-10-22), workbook "Table 14.7a
 * Annual pay - Gross 2026", sheet "Full-Time", SOC 2020 unit group 2134 (Programmers and
 * software development professionals): median 59862.5, P10 33352.4, P25 43509.4,
 * P75 82148.7, P90 114051.2, 362 thousand jobs. Read from the stored workbook in
 * data/raw/api/, which is the unmodified ONS file.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { PercentileExtractSchema } from "../../src/data/rawSchema";
import {
  ASHE_PERCENTILE_COLUMNS,
  buildExtract,
  extractsFromWorkbook,
  readSheet,
  readZip,
  renderExtract,
  rowForOccupation,
  type Row,
} from "../../scripts/ashe-fetch";

const ROOT = join(import.meta.dirname, "../..");
const API_DIR = join(ROOT, "data/raw/api");
const workbookFile = readdirSync(API_DIR).find((f) => /^ons-ashe-table14-7a-.*\.xlsx$/.test(f))!;
const workbook = readFileSync(join(API_DIR, workbookFile));

/** A sheet shaped like the ONS one: title, blank, two header lines, column header, then rows. */
function sheet(rows: Row[], title = "Table 14 .7a   Annual pay - Gross (£) - For full-time employee jobsa: United Kingdom 2026"): Row[] {
  const header: Row = ["Description", "Code", "(thousand)", "Median", "change", "Mean", "change", 10, 20, 25, 30, 40, 60, 70, 75, 80, 90];
  return [[title], [], [], [], header, ...rows];
}
const ROW_2134: Row = [
  "   Programmers and software development professionals ", "'2134", 362, 59862.5, 5.4, 69120.6, 4.9,
  33352.4, 40335, 43509.4, 46769.4, 53008.7, 67275.4, 75824.5, 82148.7, 88504.1, 114051.2,
];

describe("readZip / readSheet on the stored ONS workbook", () => {
  it("opens the xlsx and finds the Full-Time sheet", () => {
    const rows = readSheet(workbook, "Full-Time");
    expect(String(rows[0]![0])).toMatch(/Table 14 \.7a\s+Annual pay - Gross.*full-time employee jobs.*United Kingdom 2026/i);
  });

  it("reads numbers as numbers and suppression marks as the literal 'x'", () => {
    const rows = readSheet(workbook, "Full-Time");
    const web = rowForOccupation(rows, "2141"); // Web design professionals: P10 is suppressed
    expect(web[7]).toBe("x");
    const dev = rowForOccupation(rows, "2134");
    expect(dev[3]).toBe(59862.5);
  });

  it("refuses a sheet name that is not in the workbook", () => {
    expect(() => readSheet(workbook, "No Such Sheet")).toThrow(/No Such Sheet/);
  });

  it("refuses bytes that are not a zip", () => {
    expect(() => readZip(Buffer.from("not a zip"))).toThrow(/zip/i);
  });
});

describe("rowForOccupation", () => {
  it("finds the unit group by its apostrophe-prefixed ONS code", () => {
    expect(rowForOccupation(sheet([ROW_2134]), "2134")[1]).toBe("'2134");
  });

  it("does not match a longer code that merely starts the same way", () => {
    const other: Row = ["   Other", "'21340", 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1];
    expect(() => rowForOccupation(sheet([other]), "2134")).toThrow(/2134/);
  });

  it("refuses a duplicate code", () => {
    expect(() => rowForOccupation(sheet([ROW_2134, ROW_2134]), "2134")).toThrow(/more than one/);
  });
});

describe("buildExtract", () => {
  it("reads P10/P25/median/P75/P90 from the right columns and rounds to whole pounds", () => {
    const e = buildExtract(sheet([ROW_2134]), "engineer", "2026-12-22");
    expect(e.points).toEqual({ p10: 33352, p25: 43509, p50: 59863, p75: 82149, p90: 114051 });
    expect(e.employment).toBe(362000);
    expect(e.currency).toBe("GBP");
    expect(e.occupation).toMatchObject({ system: "SOC 2020", code: "2134", match: "direct" });
    expect(e.location).toBe("uk");
    expect(e.source.verified).toBe(true);
    expect(PercentileExtractSchema.safeParse(e).success).toBe(true);
  });

  it("names the percentile columns so a shifted column cannot slip through", () => {
    expect(ASHE_PERCENTILE_COLUMNS).toEqual({ 10: 7, 25: 9, 75: 14, 90: 16 });
  });

  it("refuses a header whose percentile columns are not P10,20,25,30,40,60,70,75,80,90", () => {
    const rows = sheet([ROW_2134]);
    (rows[4] as Row)[9] = 30; // swap a column label
    expect(() => buildExtract(rows, "engineer", "2026-12-22")).toThrow(/header/i);
  });

  it("refuses a suppressed point rather than filling it in", () => {
    for (const col of [3, 7, 9, 14, 16]) {
      const row = [...ROW_2134] as Row;
      row[col] = "x";
      expect(() => buildExtract(sheet([row]), "engineer", "2026-12-22")).toThrow(/suppressed|not a number/i);
    }
  });

  it("refuses a table that is not UK full-time annual gross pay", () => {
    expect(() => buildExtract(sheet([ROW_2134], "Table 14 .1a   Weekly pay - Gross (£) - For full-time employee jobsa: United Kingdom 2026"), "engineer", "2026-12-22")).toThrow(/title/i);
    expect(() => buildExtract(sheet([ROW_2134], "Table 14 .7a   Annual pay - Gross (£) - For all employee jobsa: United Kingdom 2026"), "engineer", "2026-12-22")).toThrow(/title/i);
  });

  it("has no extract for roles ASHE cannot supply (designer: P90 suppressed for every design unit group)", () => {
    expect(() => buildExtract(sheet([ROW_2134]), "designer", "2026-12-22")).toThrow(/designer/);
  });

  it("carries the Open Government Licence notice and no endorsement claim", () => {
    const e = buildExtract(sheet([ROW_2134]), "engineer", "2026-12-22");
    expect(e.retrieval.notice).toContain("Open Government Licence v3.0");
    expect(e.retrieval.notice).toContain("https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/");
    expect(e.retrieval.notice).toMatch(/not endorsed/i);
  });
});

describe("extractsFromWorkbook on the stored ONS workbook", () => {
  it("builds the engineer/uk extract with the published SOC 2134 figures", () => {
    const [only, ...rest] = extractsFromWorkbook(workbook, "2026-12-22");
    expect(rest).toEqual([]);
    expect(only!.path).toBe("data/raw/extracts/uk/engineer/ons-ashe-2026.yaml");
    expect(only!.extract.points).toEqual({ p10: 33352, p25: 43509, p50: 59863, p75: 82149, p90: 114051 });
  });

  it("is exactly what is committed (no hand edits)", () => {
    for (const { path, extract } of extractsFromWorkbook(workbook, "2026-12-22")) {
      expect(readFileSync(join(ROOT, path), "utf8")).toBe(renderExtract(extract));
    }
  });
});
