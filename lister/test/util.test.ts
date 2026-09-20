import { describe, expect, it } from "vitest";
import { fitLength, scrubMarketplaceReferences, toSku } from "../src/util.js";

describe("toSku", () => {
  it("produces safe, upper-case SKUs", () => {
    expect(toSku("b0abc12345")).toBe("B0ABC12345");
    expect(toSku("my item / red", "SHOP-")).toBe("SHOP-MY-ITEM-RED");
  });
  it("caps at 50 characters", () => {
    expect(toSku("x".repeat(80)).length).toBe(50);
  });
});

describe("fitLength", () => {
  it("leaves short text alone", () => {
    expect(fitLength("Hello  world", 80)).toBe("Hello world");
  });
  it("cuts on a word boundary", () => {
    const out = fitLength("Stainless Steel Electric Kettle with Rapid Boil and Auto Shut Off", 30);
    expect(out.length).toBeLessThanOrEqual(30);
    expect(out.endsWith(" ")).toBe(false);
    expect(out).toBe("Stainless Steel Electric");
  });
  it("does not end on a dangling connector or comma", () => {
    expect(fitLength("Brewmate Stainless Steel Electric Kettle 1.7L, 3000W Rapid Boil, Cordless with Auto Shut-Off", 80)).toBe(
      "Brewmate Stainless Steel Electric Kettle 1.7L, 3000W Rapid Boil, Cordless",
    );
    expect(fitLength("Red Mug, Blue Mug, Green Mug,", 20)).toBe("Red Mug, Blue Mug");
  });
});

describe("scrubMarketplaceReferences", () => {
  it("removes Amazon / ASIN / Prime mentions", () => {
    expect(scrubMarketplaceReferences("Great kettle, Amazon's Choice, ASIN: B0ABC12345, Prime eligible.")).toBe(
      "Great kettle, Choice.",
    );
    expect(scrubMarketplaceReferences("Sold on amazon.co.uk")).toBe("Sold on");
  });
  it("keeps normal text intact", () => {
    expect(scrubMarketplaceReferences("Prime numbers are fun")).toBe("Prime numbers are fun");
  });
});
