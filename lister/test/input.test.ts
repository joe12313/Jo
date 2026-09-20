import { describe, expect, it } from "vitest";
import { parseInput } from "../src/input.js";

describe("parseInput", () => {
  it("parses CSV with mixed-case headers and blank optionals", () => {
    const rows = parseInput(
      `asin,sku,quantity,price,photos_dir,image_urls,category_id,condition
B0EXAMPLE01,KETTLE,3,,,,,NEW
B0EXAMPLE02,,1,14.99,,https://a.test/1.jpg|https://a.test/2.jpg,9999,
`,
      "items.csv",
    );
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({ id: "B0EXAMPLE01", sku: "KETTLE", quantity: 3, condition: "NEW" });
    expect(rows[0].price).toBeUndefined();
    expect(rows[1]).toMatchObject({
      id: "B0EXAMPLE02",
      quantity: 1,
      price: 14.99,
      imageUrls: ["https://a.test/1.jpg", "https://a.test/2.jpg"],
      categoryId: "9999",
    });
  });

  it("parses JSON arrays", () => {
    const rows = parseInput(JSON.stringify([{ id: "X1", quantity: 2 }]), "items.json");
    expect(rows[0]).toEqual({ id: "X1", quantity: 2 });
  });

  it("reports bad rows clearly", () => {
    expect(() => parseInput(`asin,quantity\nB0X,-1\n`, "bad.csv")).toThrow(/Row 1 of bad.csv/);
    expect(() => parseInput(`asin,condition\nB0X,MINT\n`, "bad.csv")).toThrow(/condition/);
  });
});
