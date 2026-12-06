import { describe, expect, it } from "vitest";
import { addMinor, convert, mulRate, toMajor, toMinor } from "../../src/engine/money";

describe("toMinor", () => {
  it("rounds half away from zero", () => {
    expect(toMinor(1234.565)).toBe(123457);
    expect(toMinor(-0.005)).toBe(-1);
  });

  it("is not fooled by binary float error on 2-decimal inputs", () => {
    // 1.005 * 100 === 100.49999999999999 in IEEE-754
    expect(toMinor(1.005)).toBe(101);
  });

  it("throws RangeError on non-finite input", () => {
    expect(() => toMinor(NaN)).toThrow(RangeError);
    expect(() => toMinor(Infinity)).toThrow(RangeError);
  });
});

describe("arithmetic", () => {
  it("toMajor inverts toMinor", () => {
    expect(toMajor(toMinor(1090.7))).toBe(1090.7);
  });

  it("addMinor sums", () => {
    expect(addMinor(toMinor(1.1), toMinor(2.2), toMinor(3.3))).toBe(toMinor(6.6));
    expect(addMinor()).toBe(0);
  });

  it("mulRate applies a rate with rounding", () => {
    expect(mulRate(toMinor(100000), 0.0765)).toBe(toMinor(7650));
  });

  it("convert goes EUR -> USD using USD-per-unit rates", () => {
    expect(convert(toMinor(1000), 1.0907, 1)).toBe(toMinor(1090.7));
  });
});
