import { describe, expect, it } from "vitest";
import { computePrice, formatPrice, roundTo99 } from "../src/pricing.js";

const rules = { markupPercent: 25, fixedFee: 2, min: 4.99, roundTo99: true };

describe("roundTo99", () => {
  it("rounds up to the next x.99", () => {
    expect(roundTo99(12.34)).toBe(12.99);
    expect(roundTo99(12.99)).toBe(12.99);
    expect(roundTo99(13.0)).toBe(13.99);
    expect(roundTo99(0.5)).toBe(0.99);
  });
});

describe("computePrice", () => {
  it("applies markup, fee and .99 rounding", () => {
    // 24.99 * 1.25 + 2 = 33.2375 -> 33.99
    expect(computePrice(24.99, rules)).toBe(33.99);
  });
  it("respects the minimum", () => {
    expect(computePrice(0.5, rules)).toBe(4.99);
  });
  it("can skip rounding", () => {
    expect(computePrice(10, { ...rules, roundTo99: false })).toBe(14.5);
  });
  it("rejects nonsense", () => {
    expect(() => computePrice(-1, rules)).toThrow();
    expect(() => computePrice(NaN, rules)).toThrow();
  });
});

describe("formatPrice", () => {
  it("always has two decimals", () => {
    expect(formatPrice(5)).toBe("5.00");
    expect(formatPrice(12.5)).toBe("12.50");
  });
});
