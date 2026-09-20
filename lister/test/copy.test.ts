import { describe, expect, it } from "vitest";
import { fallbackCopy, sanitiseCopy, TITLE_MAX } from "../src/listing/copy.js";
import type { Product } from "../src/types.js";

const product: Product = {
  sourceId: "B0X",
  title: "Stainless Steel Electric Kettle 1.7L, 3000W Rapid Boil, Cordless with Auto Shut-Off — Amazon Exclusive Edition",
  brand: "Brewmate",
  model: "BM-K17S",
  features: ["Boils fast", "ASIN: B0ABC12345 listed on Amazon.co.uk"],
  color: "Silver",
};

const aspects = [
  { name: "Brand", required: true, values: [] },
  { name: "Colour", required: false, values: ["Silver", "Black"] },
  { name: "Type", required: true, values: ["Electric Kettle", "Stovetop Kettle"] },
];

describe("fallbackCopy", () => {
  it("fits the title and scrubs marketplace references", () => {
    const c = fallbackCopy(product, aspects);
    expect(c.title.length).toBeLessThanOrEqual(TITLE_MAX);
    expect(c.title).not.toMatch(/amazon/i);
    expect(c.htmlDescription).not.toMatch(/amazon|ASIN|B0ABC12345/i);
    expect(c.aspects).toEqual({ Brand: ["Brewmate"], Colour: ["Silver"] });
  });
});

describe("sanitiseCopy", () => {
  it("drops unknown aspects and non-allowed values, normalises case", () => {
    const c = sanitiseCopy(
      {
        title: "x".repeat(120),
        shortDescription: "Buy on Amazon today",
        htmlDescription: "<p>ok</p>",
        aspects: { Brand: ["Brewmate"], Colour: ["silver", "Purple"], Type: ["electric kettle"], Wattage: ["3000W"] },
      },
      product,
      aspects,
    );
    expect(c.title.length).toBe(TITLE_MAX);
    expect(c.shortDescription).toBe("Buy on today");
    expect(c.aspects).toEqual({ Brand: ["Brewmate"], Colour: ["Silver"], Type: ["Electric Kettle"] });
  });

  it("always adds Brand when the product has one", () => {
    const c = sanitiseCopy({ title: "t", shortDescription: "", htmlDescription: "", aspects: {} }, product, aspects);
    expect(c.aspects.Brand).toEqual(["Brewmate"]);
  });
});
