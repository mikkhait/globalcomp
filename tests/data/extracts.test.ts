/**
 * The raw extracts under data/raw/extracts are the audit trail for every band
 * that is not "earlier estimate — unverified". Two guarantees:
 *   - every committed band built from extracts is exactly what band-build
 *     produces from them (regenerable, no hand edits);
 *   - no extract claims "verified" without naming a URL and a date.
 */
import { describe, expect, it } from "vitest";
import { checkDrift, loadExtracts } from "../../scripts/band-build";

const extracts = loadExtracts();

describe("raw extracts", () => {
  it("builds to exactly the committed band files", () => {
    expect(checkDrift(extracts)).toEqual([]);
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
