/**
 * The ca-bc (British Columbia) percentile extracts: ESDC Job Bank wage data converted
 * from hourly to annual, with the unmodified responses they are derived from.
 *
 * Two guarantees:
 *   - the committed extracts are exactly what the stored responses build to (no hand
 *     edits), so every published number can be re-derived;
 *   - the notices the two licences require travel with the extracts and the bands.
 */
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";
import {
  LFS_HOURS_RAW_PATH,
  type HoursResponse,
  OUTLOOK_RAW_PATH,
  WAGES_RAW_PATH,
  buildExtracts,
  renderExtract,
} from "../../scripts/jobbank-fetch";

const ROOT = join(import.meta.dirname, "../..");
const apiDir = join(ROOT, "data/raw/api");

const retrievedOn = (prefix: string): string => {
  const file = readdirSync(apiDir).find((f) => f.startsWith(prefix) && /retrieved-\d{4}-\d{2}-\d{2}\./.test(f));
  if (!file) throw new Error(`no stored file starting with ${prefix}`);
  return /retrieved-(\d{4}-\d{2}-\d{2})\./.exec(file)![1]!;
};

describe("ca-bc ESDC Job Bank extracts", () => {
  const wagesFile = readdirSync(apiDir).filter((f) => /^esdc-jobbank-wages-2026-retrieved-\d{4}-\d{2}-\d{2}\.json$/.test(f));
  const outlookFile = readdirSync(apiDir).filter((f) => /^esdc-employment-outlooks-2026-2028-retrieved-\d{4}-\d{2}-\d{2}\.xlsx$/.test(f));
  const hoursFile = readdirSync(apiDir).filter((f) => /^statcan-lfs-14100408-usual-hours-bc-retrieved-\d{4}-\d{2}-\d{2}\.json$/.test(f));

  it("keeps exactly one unmodified wages response, outlooks workbook and hours response", () => {
    expect(wagesFile).toHaveLength(1);
    expect(outlookFile).toHaveLength(1);
    expect(hoursFile).toHaveLength(1);
  });

  it("are exactly what the stored responses build to (no hand edits)", () => {
    const on = retrievedOn("esdc-jobbank-wages-2026-");
    const wages = JSON.parse(readFileSync(join(ROOT, WAGES_RAW_PATH(on)), "utf8")) as unknown;
    const hours = JSON.parse(readFileSync(join(ROOT, LFS_HOURS_RAW_PATH(on)), "utf8")) as HoursResponse;
    const outlooks = readFileSync(join(ROOT, OUTLOOK_RAW_PATH(on)));
    const stale: string[] = [];
    for (const { path, extract } of buildExtracts({ wages, hours, outlooks }, on)) {
      if (readFileSync(join(ROOT, path), "utf8") !== renderExtract(extract)) stale.push(path);
    }
    expect(stale).toEqual([]);
  });

  it("cover ca-bc engineer and designer only", () => {
    const files = readdirSync(join(ROOT, "data/raw/extracts/ca-bc")).sort();
    expect(files).toEqual(["designer", "engineer"]);
  });

  it("carry the licences of both publishers", () => {
    for (const role of ["engineer", "designer"]) {
      const extract = parse(
        readFileSync(join(ROOT, `data/raw/extracts/ca-bc/${role}/jobbank-wages-2026.yaml`), "utf8"),
      ) as { retrieval: { notice: string } };
      expect(extract.retrieval.notice).toContain("Open Government Licence – Canada");
      expect(extract.retrieval.notice).toContain("https://open.canada.ca/en/open-government-licence-canada");
      expect(extract.retrieval.notice).toContain("This does not constitute an endorsement by Statistics Canada of this product.");
    }
  });

  it("state the hourly-to-annual conversion and its hours basis", () => {
    for (const role of ["engineer", "designer"]) {
      const extract = parse(
        readFileSync(join(ROOT, `data/raw/extracts/ca-bc/${role}/jobbank-wages-2026.yaml`), "utf8"),
      ) as { source: { sample: string }; points: Record<string, number>; employment: number };
      expect(extract.source.sample).toContain("converted to annual");
      expect(extract.source.sample).toContain("14-10-0408-01");
      expect(extract.employment).toBeGreaterThan(0);
      for (const [k, v] of Object.entries(extract.points)) expect(Number.isInteger(v), `${role} ${k}`).toBe(true);
    }
  });

  it("feed low-confidence ca-bc bands that say they are derived from the Job Bank", () => {
    const engineer = parse(readFileSync(join(ROOT, "data/bands/engineer/ca-bc.yaml"), "utf8")) as {
      confidence: string;
      currency: string;
      sources: Array<{ name: string; verified: boolean; sample: string }>;
      levels: Record<string, { p50: number }>;
    };
    expect(engineer.confidence).toBe("low");
    expect(engineer.currency).toBe("CAD");
    expect(engineer.sources).toHaveLength(1);
    expect(engineer.sources[0]!.name).toMatch(/^Derived from ESDC Job Bank wages 2026/);
    expect(engineer.sources[0]!.verified).toBe(true);
    expect(engineer.sources[0]!.sample).toContain("Open Government Licence – Canada");
    // L4 sits on the occupation median: $57.88/hour x 2007.2 hours (52 x 38.6 pooled hours)
    expect(engineer.levels.L4!.p50).toBe(116177);

    const designer = parse(readFileSync(join(ROOT, "data/bands/designer/ca-bc.yaml"), "utf8")) as {
      confidence: string;
      sources: Array<{ name: string }>;
      levels: Record<string, { p50: number }>;
    };
    expect(designer.confidence).toBe("low");
    expect(designer.sources[0]!.name).toMatch(/^Derived from ESDC Job Bank wages 2026/);
    // L4 sits on the occupation median: $34.33/hour x 2007.2 hours
    expect(designer.levels.L4!.p50).toBe(68907);
  });
});
