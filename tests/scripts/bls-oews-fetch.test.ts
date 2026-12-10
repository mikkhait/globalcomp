/**
 * BLS OEWS fetch: series ids, response parsing and extract building.
 * The fixture values are the real May-2025 OEWS figures for California
 * Software Developers (SOC 15-1252) as returned by the BLS public API on
 * 2026-12-09; datatype codes per https://download.bls.gov/pub/time.series/oe/oe.datatype
 * (01 employment, 11 P10, 12 P25, 13 median, 14 P75, 15 P90 — all annual).
 */
import { describe, expect, it } from "vitest";
import { PercentileExtractSchema } from "../../src/data/rawSchema";
import { buildExtract, parseResponses, seriesId, seriesIdsFor, STATE_AREAS } from "../../scripts/bls-oews-fetch";

const CA_ENGINEER: Record<string, string> = {
  "01": "284390",
  "11": "105060",
  "12": "136990",
  "13": "174410",
  "14": "216670",
  "15": "272670",
};

function response(values: Record<string, string>, over: Partial<{ year: string; period: string; status: string }> = {}) {
  return {
    status: over.status ?? "REQUEST_SUCCEEDED",
    responseTime: 10,
    message: [],
    Results: {
      series: Object.entries(values).map(([dt, value]) => ({
        seriesID: seriesId("0600000", "151252", dt),
        data: [{ year: over.year ?? "2025", period: over.period ?? "A01", periodName: "Annual", latest: "true", value, footnotes: [{}] }],
      })),
    },
  };
}

describe("seriesId", () => {
  it("builds the 25-character OEWS id: state area, all industries, SOC without the dash, datatype", () => {
    expect(seriesId("0600000", "151252", "13")).toBe("OEUS060000000000015125213");
    expect(seriesId("0600000", "151252", "13")).toHaveLength(25);
  });

  it("asks for employment and the five annual percentiles, and nothing else", () => {
    expect(seriesIdsFor("us-ca", "151252").map((s) => s.slice(-2))).toEqual(["01", "11", "12", "13", "14", "15"]);
  });

  it("covers the four US states by their FIPS codes", () => {
    expect(Object.fromEntries(Object.entries(STATE_AREAS).map(([k, v]) => [k, v.area]))).toEqual({
      "us-ca": "0600000",
      "us-ny": "3600000",
      "us-tx": "4800000",
      "us-wa": "5300000",
    });
  });
});

describe("parseResponses", () => {
  it("returns every series value as a number keyed by series id", () => {
    const parsed = parseResponses([response(CA_ENGINEER)], 2025);
    expect(parsed.get(seriesId("0600000", "151252", "13"))).toBe(174410);
    expect(parsed.size).toBe(6);
  });

  it("refuses a failed request", () => {
    expect(() => parseResponses([response(CA_ENGINEER, { status: "REQUEST_NOT_PROCESSED" })], 2025)).toThrow(/REQUEST_NOT_PROCESSED/);
  });

  it("refuses a wage that is not a plain number (BLS marks suppressed and top-coded values with symbols)", () => {
    expect(() => parseResponses([response({ ...CA_ENGINEER, "15": "-" })], 2025)).toThrow(/not a number/);
    expect(() => parseResponses([response({ ...CA_ENGINEER, "15": "239,200+" })], 2025)).toThrow(/not a number/);
  });

  it("refuses data from a different reference year than the one asked for", () => {
    expect(() => parseResponses([response(CA_ENGINEER, { year: "2024" })], 2025)).toThrow(/2024/);
  });

  it("refuses a series with no data point", () => {
    const r = response(CA_ENGINEER);
    r.Results.series[0]!.data = [];
    expect(() => parseResponses([r], 2025)).toThrow(/no data/);
  });
});

describe("buildExtract", () => {
  const values = parseResponses([response(CA_ENGINEER)], 2025);
  const extract = buildExtract("us-ca", "engineer", values, "2026-12-09");

  it("keeps the published numbers exactly, labelled by percentile", () => {
    expect(extract.points).toEqual({ p10: 105060, p25: 136990, p50: 174410, p75: 216670, p90: 272670 });
    expect(extract.employment).toBe(284390);
  });

  it("records the occupation, the series ids, the access date and BLS's required notice", () => {
    expect(extract.occupation).toMatchObject({ system: "SOC 2018", code: "15-1252", title: "Software Developers", match: "direct" });
    expect(extract.retrieval.seriesIds).toHaveLength(6);
    expect(extract.retrieval.retrievedOn).toBe("2026-12-09");
    expect(extract.retrieval.notice).toContain("BLS.gov cannot vouch for the data or analyses derived from these data after the data have been retrieved from BLS.gov");
  });

  it("validates against the extract schema, as verified with a url and the reference-period date", () => {
    const parsed = PercentileExtractSchema.parse(extract);
    expect(parsed.source.verified).toBe(true);
    expect(parsed.source.asOf).toBe("2025-05-01");
    expect(parsed.source.url).toMatch(/^https:\/\/www\.bls\.gov\//);
  });

  it("marks a role with no exact occupation as a proxy and says which occupation stands in", () => {
    const pmValues = new Map<string, number>();
    for (const id of seriesIdsFor("us-ca", "131082")) pmValues.set(id, 100000);
    const pm = buildExtract("us-ca", "pm", pmValues, "2026-12-09");
    expect(pm.occupation.match).toBe("proxy");
    expect(pm.occupation.code).toBe("13-1082");
    expect(pm.occupation.note).toMatch(/project/i);
  });
});

describe("PercentileExtractSchema", () => {
  const good = buildExtract("us-ca", "engineer", parseResponses([response(CA_ENGINEER)], 2025), "2026-12-09");

  it("rejects percentiles that are out of order", () => {
    const bad = { ...good, points: { ...good.points, p25: good.points.p75 + 1 } };
    expect(PercentileExtractSchema.safeParse(bad).success).toBe(false);
  });

  it("rejects a verified source without a url", () => {
    const { url: _url, ...source } = good.source;
    expect(PercentileExtractSchema.safeParse({ ...good, source }).success).toBe(false);
  });
});
