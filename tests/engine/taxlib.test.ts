import { describe, expect, it } from "vitest";
import { toMinor, type Minor } from "../../src/engine/money";
import { band, bracketsFromYaml, taper } from "../../src/engine/taxlib";

describe("band", () => {
  it("charges the rate on the slice between lower and upper", () => {
    expect(band(toMinor(80000), toMinor(12570), toMinor(50270), 0.08)).toBe(toMinor(3016));
  });
  it("is zero below the lower bound", () => {
    expect(band(toMinor(10000), toMinor(12570), toMinor(50270), 0.08)).toBe(0);
  });
  it("is open-ended with a null upper bound", () => {
    expect(band(toMinor(80000), toMinor(50270), null, 0.02)).toBe(toMinor(594.6));
  });
});

describe("taper", () => {
  it("reduces linearly between start and end (UK allowance: -£1 per £2 over £100k)", () => {
    expect(taper(toMinor(12570), toMinor(110000), toMinor(100000), toMinor(125140), 0 as Minor)).toBe(toMinor(7570));
  });
  it("is the full amount at or below start and reduceTo at or above end", () => {
    expect(taper(toMinor(12570), toMinor(90000), toMinor(100000), toMinor(125140), 0 as Minor)).toBe(toMinor(12570));
    expect(taper(toMinor(12570), toMinor(200000), toMinor(100000), toMinor(125140), 0 as Minor)).toBe(0);
  });
  it("tapers to a floor (Canada BPA 16,452 -> 14,829)", () => {
    const mid = taper(toMinor(16452), toMinor(219961), toMinor(181440), toMinor(258482), toMinor(14829));
    expect(mid).toBe(toMinor(15640.5));
  });
});

describe("bracketsFromYaml", () => {
  it("converts major units to Minor brackets", () => {
    expect(bracketsFromYaml([{ upTo: 100, rate: 0.1 }, { upTo: null, rate: 0.2 }])).toEqual([
      { upTo: 10000, rate: 0.1 },
      { upTo: null, rate: 0.2 },
    ]);
  });
  it("rejects a list without a final open-ended bracket", () => {
    expect(() => bracketsFromYaml([{ upTo: 100, rate: 0.1 }])).toThrow(RangeError);
  });
});
