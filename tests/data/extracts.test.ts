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
    const keys = [...loadPercentileExtracts().keys()].sort();
    const want = ["us-ca", "us-ny", "us-tx", "us-wa"].flatMap((l) =>
      ["dataEngineer", "designer", "devOpsEngineer", "engineer", "pm"].map((r) => `${r}/${l}`),
    );
    expect(keys).toEqual(want.sort());
  });

  it("carry BLS's required notice", () => {
    for (const list of loadPercentileExtracts().values()) {
      for (const e of list) expect(e.retrieval.notice).toContain("BLS.gov cannot vouch for the data");
    }
  });
});
