/**
 * The raw extracts under data/raw/extracts are the audit trail for every band
 * that is not "earlier estimate — unverified". Two guarantees:
 *   - every committed band built from extracts is exactly what band-build
 *     produces from them (regenerable, no hand edits);
 *   - no extract claims "verified" without naming a URL and a date.
 */
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { checkDrift, loadExtracts, loadLevelModel, loadPercentileExtracts } from "../../scripts/band-build";
import { parse } from "yaml";
import { extractsFromWorkbook as asheExtractsFromWorkbook, renderExtract as asheRenderExtract } from "../../scripts/ashe-fetch";
import { extractsFromResponses, renderExtract } from "../../scripts/bls-oews-fetch";

const ROOT = join(import.meta.dirname, "../..");

const extracts = loadExtracts();

describe("raw extracts", () => {
  it("builds to exactly the committed band files", () => {
    expect(checkDrift(extracts, loadPercentileExtracts(), loadLevelModel())).toEqual([]);
  });

  it("gives every verified source a URL and a real date", () => {
    const bad: string[] = [];
    for (const [key, list] of extracts) {
      for (const e of list) {
        if (!e.source.verified) continue;
        if (!e.source.url) bad.push(`${key}: "${e.source.name}" is verified but has no url`);
        if (!/^\d{4}-\d{2}-\d{2}$/.test(e.source.asOf)) bad.push(`${key}: "${e.source.name}" has asOf "${e.source.asOf}"`);
      }
    }
    expect(bad).toEqual([]);
  });
});

describe("ONS ASHE extracts", () => {
  const apiDir = join(ROOT, "data/raw/api");
  const files = readdirSync(apiDir).filter((f) => /^ons-ashe-table14-7a-2026-provisional-retrieved-\d{4}-\d{2}-\d{2}\.xlsx$/.test(f));

  it("keeps exactly one unmodified ONS workbook to derive them from", () => {
    expect(files).toHaveLength(1);
  });

  it("are exactly what the stored workbook builds to (no hand edits)", () => {
    const file = files[0]!;
    const retrievedOn = /retrieved-(\d{4}-\d{2}-\d{2})\.xlsx$/.exec(file)![1]!;
    const stale: string[] = [];
    for (const { path, extract } of asheExtractsFromWorkbook(readFileSync(join(apiDir, file)), retrievedOn)) {
      if (readFileSync(join(ROOT, path), "utf8") !== asheRenderExtract(extract)) stale.push(path);
    }
    expect(stale).toEqual([]);
  });

  it("cover uk engineer only: designer has no usable ASHE unit group, proxy roles have none", () => {
    const keys = [...loadPercentileExtracts().keys()].filter((k) => k.endsWith("/uk"));
    expect(keys).toEqual(["engineer/uk"]);
  });

  it("carry the Open Government Licence v3.0 attribution", () => {
    for (const [key, list] of loadPercentileExtracts()) {
      if (!key.endsWith("/uk")) continue;
      for (const e of list) {
        expect(e.retrieval.notice).toContain("Open Government Licence v3.0");
        expect(e.retrieval.notice).toContain("https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/");
      }
    }
  });

  it("feed a low-confidence engineer/uk band that says it is derived from ONS and keeps the attribution", () => {
    const band = parse(readFileSync(join(ROOT, "data/bands/engineer/uk.yaml"), "utf8")) as {
      confidence: string;
      currency: string;
      sources: Array<{ name: string; verified: boolean; sample: string }>;
      levels: Record<string, { p50: number }>;
    };
    expect(band.confidence).toBe("low");
    expect(band.currency).toBe("GBP");
    expect(band.sources).toHaveLength(1);
    expect(band.sources[0]!.name).toMatch(/^Derived from ONS ASHE/);
    expect(band.sources[0]!.verified).toBe(true);
    expect(band.sources[0]!.sample).toContain("Open Government Licence v3.0");
    // L4 sits on the occupation median (P50 59862.5, rounded)
    expect(band.levels.L4!.p50).toBe(59863);
  });
});

describe("BLS OEWS extracts", () => {
  const apiDir = join(ROOT, "data/raw/api");
  const files = readdirSync(apiDir).filter((f) => /^bls-oews-2025-retrieved-\d{4}-\d{2}-\d{2}\.json$/.test(f));

  it("keeps exactly one unmodified API response to derive them from", () => {
    expect(files).toHaveLength(1);
  });

  it("are exactly what the stored API response builds to (no hand edits)", () => {
    const file = files[0]!;
    const retrievedOn = /retrieved-(\d{4}-\d{2}-\d{2})\.json$/.exec(file)![1]!;
    const responses = JSON.parse(readFileSync(join(apiDir, file), "utf8")) as unknown[];
    const stale: string[] = [];
    for (const { path, extract } of extractsFromResponses(responses, retrievedOn)) {
      if (readFileSync(join(ROOT, path), "utf8") !== renderExtract(extract)) stale.push(path);
    }
    expect(stale).toEqual([]);
  });

  it("cover the four US states for all five roles", () => {
    const keys = [...loadPercentileExtracts().keys()].filter((k) => /\/us-/.test(k)).sort();
    const want = ["us-ca", "us-ny", "us-tx", "us-wa"].flatMap((l) =>
      ["dataEngineer", "designer", "devOpsEngineer", "engineer", "pm"].map((r) => `${r}/${l}`),
    );
    expect(keys).toEqual(want.sort());
  });

  it("carry BLS's required notice", () => {
    for (const [key, list] of loadPercentileExtracts()) {
      if (!/\/us-/.test(key)) continue;
      for (const e of list) expect(e.retrieval.notice).toContain("BLS.gov cannot vouch for the data");
    }
  });
});
