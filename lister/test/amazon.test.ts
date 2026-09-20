import { describe, expect, it, vi } from "vitest";
import { fetchAmazonProducts, mapItem, signRequest } from "../src/sources/amazon.js";

const creds = { accessKey: "AKIAEXAMPLE", secretKey: "secret", partnerTag: "tag-21", marketplace: "www.amazon.co.uk" };

describe("signRequest", () => {
  it("builds a deterministic SigV4 request", () => {
    const now = new Date("2026-01-02T03:04:05.000Z");
    const req = signRequest(creds, "GetItems", { ItemIds: ["B0X"] }, now);
    expect(req.url).toBe("https://webservices.amazon.co.uk/paapi5/getitems");
    expect(req.headers["x-amz-date"]).toBe("20260102T030405Z");
    expect(req.headers["x-amz-target"]).toBe("com.amazon.paapi5.v1.ProductAdvertisingAPIv1.GetItems");
    expect(req.headers.authorization).toMatch(
      /^AWS4-HMAC-SHA256 Credential=AKIAEXAMPLE\/20260102\/eu-west-1\/ProductAdvertisingAPI\/aws4_request, SignedHeaders=content-encoding;content-type;host;x-amz-date;x-amz-target, Signature=[0-9a-f]{64}$/,
    );
    // Same inputs -> same signature
    expect(signRequest(creds, "GetItems", { ItemIds: ["B0X"] }, now).headers.authorization).toBe(req.headers.authorization);
    // Different body -> different signature
    expect(signRequest(creds, "GetItems", { ItemIds: ["B0Y"] }, now).headers.authorization).not.toBe(req.headers.authorization);
  });

  it("rejects unknown marketplaces", () => {
    expect(() => signRequest({ ...creds, marketplace: "www.amazon.mars" }, "GetItems", {})).toThrow(/Unsupported/);
  });
});

describe("mapItem", () => {
  it("normalises a PA-API item", () => {
    const p = mapItem({
      ASIN: "B0X",
      DetailPageURL: "https://www.amazon.co.uk/dp/B0X",
      ItemInfo: {
        Title: { DisplayValue: "Kettle" },
        Features: { DisplayValues: ["Fast", "Shiny"] },
        ByLineInfo: { Brand: { DisplayValue: "Brewmate" } },
        ManufactureInfo: { Model: { DisplayValue: "K17" } },
        ProductInfo: { Color: { DisplayValue: "Silver" } },
        ExternalIds: { EANs: { DisplayValues: ["5012345678900"] } },
      },
      Offers: { Listings: [{ Price: { Amount: 24.99, Currency: "GBP" } }] },
    });
    expect(p).toEqual({
      sourceId: "B0X",
      title: "Kettle",
      brand: "Brewmate",
      model: "K17",
      features: ["Fast", "Shiny"],
      color: "Silver",
      size: undefined,
      ean: ["5012345678900"],
      upc: undefined,
      sourcePrice: 24.99,
      currency: "GBP",
      sourceUrl: "https://www.amazon.co.uk/dp/B0X",
    });
  });
});

describe("fetchAmazonProducts", () => {
  it("batches in tens and de-duplicates", async () => {
    const calls: string[][] = [];
    const fetchImpl = vi.fn(async (_url: string | URL | Request, init?: RequestInit) => {
      const body = JSON.parse(init!.body as string) as { ItemIds: string[] };
      calls.push(body.ItemIds);
      return new Response(
        JSON.stringify({ ItemsResult: { Items: body.ItemIds.map((a) => ({ ASIN: a, ItemInfo: { Title: { DisplayValue: a } } })) } }),
        { status: 200 },
      );
    });
    const asins = Array.from({ length: 12 }, (_, i) => `B0${String(i).padStart(8, "0")}`);
    const out = await fetchAmazonProducts(creds, [...asins, asins[0].toLowerCase()], fetchImpl as unknown as typeof fetch);
    expect(calls.map((c) => c.length)).toEqual([10, 2]);
    expect(out.size).toBe(12);
  });
});
