import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { toMinor, type Minor } from "../../src/engine/money";
import { applyBrackets, cappedContribution, type Bracket } from "../../src/engine/primitives";

const ukLike: Bracket[] = [
  { upTo: toMinor(12570), rate: 0 },
  { upTo: toMinor(50270), rate: 0.2 },
  { upTo: null, rate: 0.4 },
];

describe("applyBrackets", () => {
  it("taxes each slice at its own rate", () => {
    expect(applyBrackets(toMinor(60000), ukLike)).toBe(toMinor(11432));
  });

  it("returns 0 for a zero base", () => {
    expect(applyBrackets(toMinor(0), ukLike)).toBe(0);
  });

  it("charges nothing at the next rate when base sits exactly on a bound", () => {
    // 37,700 at 20% = 7,540; nothing at 40%
    expect(applyBrackets(toMinor(50270), ukLike)).toBe(toMinor(7540));
  });

  it("is non-decreasing in base for any increasing bracket list", () => {
    const bracketsArb = fc
      .array(fc.tuple(fc.integer({ min: 1, max: 50_000_000 }), fc.double({ min: 0, max: 1, noNaN: true })), {
        minLength: 1,
        maxLength: 6,
      })
      .map((pairs) => {
        let acc = 0;
        const bs: Bracket[] = pairs.map(([width, rate]) => {
          acc += width;
          return { upTo: acc as Minor, rate };
        });
        bs.push({ upTo: null, rate: pairs.at(-1)![1] });
        return bs;
      });
    fc.assert(
      fc.property(bracketsArb, fc.integer({ min: 0, max: 100_000_000 }), fc.integer({ min: 0, max: 1_000_000 }), (bs, base, delta) => {
        return applyBrackets((base + delta) as Minor, bs) >= applyBrackets(base as Minor, bs);
      }),
    );
  });
});

describe("applyBrackets guards", () => {
  it("refuses to leave income above the last finite bracket untaxed", () => {
    const capped: Bracket[] = [{ upTo: toMinor(50000), rate: 0.2 }];
    expect(() => applyBrackets(toMinor(100000), capped)).toThrow(RangeError);
  });

  it("rejects brackets whose upper bounds do not increase", () => {
    const unsorted: Bracket[] = [
      { upTo: toMinor(50000), rate: 0.2 },
      { upTo: toMinor(20000), rate: 0.3 },
      { upTo: null, rate: 0.4 },
    ];
    expect(() => applyBrackets(toMinor(10000), unsorted)).toThrow(RangeError);
  });

  it("rejects an open-ended bracket that is not last", () => {
    const misplaced: Bracket[] = [
      { upTo: null, rate: 0.2 },
      { upTo: toMinor(50000), rate: 0.3 },
    ];
    expect(() => applyBrackets(toMinor(10000), misplaced)).toThrow(RangeError);
  });
});

describe("cappedContribution", () => {
  it("applies the rate only up to the ceiling", () => {
    expect(cappedContribution(toMinor(200000), 0.062, toMinor(176100))).toBe(toMinor(10918.2));
  });

  it("applies the rate to the full base with no ceiling", () => {
    expect(cappedContribution(toMinor(200000), 0.062)).toBe(toMinor(12400));
  });
});
