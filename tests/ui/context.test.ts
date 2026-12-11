import { describe, expect, it } from "vitest";
import { bandRows, confidenceCounts, confidenceTag, sourcedBands } from "../../src/ui/bands";
import { toUsd } from "../../src/ui/fx";

describe("bandRows", () => {
  it("returns L2–L6 in order with p25/p50/p75", () => {
    const rows = bandRows({
      L2: { p25: 10, p50: 20, p75: 30 },
      L3: { p25: 15, p50: 25, p75: 35 },
      L4: { p25: 40, p50: 50, p75: 60 },
      L5: { p25: 70, p50: 80, p75: 90 },
      L6: { p25: 100, p50: 110, p75: 120 },
    });
    expect(rows.map((r) => r.level)).toEqual(["L2", "L3", "L4", "L5", "L6"]);
    expect(rows[2]).toEqual({ level: "L4", p25: 40, p50: 50, p75: 60 });
  });
});

describe("toUsd", () => {
  const fx = { EUR: 1.0907, GBP: 1.3056 };
  it("leaves USD unchanged", () => {
    expect(toUsd(100, "USD", fx)).toBe(100);
  });
  it("multiplies by USD-per-unit", () => {
    expect(toUsd(100, "EUR", fx)).toBeCloseTo(109.07);
  });
});

describe("confidenceTag", () => {
  it("names every confidence plainly, so a low band is never shown without a flag", () => {
    expect(confidenceTag("unverified")).toBe("Indicative band");
    expect(confidenceTag("low")).toBe("Low confidence");
    expect(confidenceTag("medium")).toBe("Medium confidence");
    expect(confidenceTag("high")).toBe("High confidence");
  });
});

describe("confidenceCounts", () => {
  it("counts bands by confidence", () => {
    expect(confidenceCounts([{ confidence: "low" }, { confidence: "unverified" }, { confidence: "low" }])).toEqual({
      unverified: 1,
      low: 2,
      medium: 0,
      high: 0,
    });
  });
});

describe("sourcedBands", () => {
  it("keeps only bands that have been re-sourced, in role/location order", () => {
    const b = (role: string, location: string, confidence: "unverified" | "low") => ({ role, location, confidence });
    const out = sourcedBands([b("pm", "us-ca", "unverified"), b("engineer", "us-ca", "low"), b("designer", "us-ca", "low")]);
    expect(out.map((x) => `${x.role}/${x.location}`)).toEqual(["designer/us-ca", "engineer/us-ca"]);
  });
});
