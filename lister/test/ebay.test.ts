import { describe, expect, it, vi } from "vitest";
import { loadConfig } from "../src/config.js";
import { EbayApiError, EbayClient } from "../src/ebay/client.js";
import { Inventory, inventoryItemPayload, offerPayload } from "../src/ebay/inventory.js";
import type { PreparedListing } from "../src/types.js";

const cfg = loadConfig({
  EBAY_CLIENT_ID: "id",
  EBAY_CLIENT_SECRET: "secret",
  EBAY_REFRESH_TOKEN: "rt",
  EBAY_ENV: "sandbox",
} as NodeJS.ProcessEnv);

const listing: PreparedListing = {
  row: { id: "B0X", quantity: 2 },
  product: { sourceId: "B0X", title: "Kettle", brand: "Brewmate", model: "K17", features: [], ean: ["5012345678900"] },
  sku: "KETTLE",
  copy: { title: "Brewmate Kettle", shortDescription: "A kettle.", htmlDescription: "<p>A kettle.</p>", aspects: { Brand: ["Brewmate"] } },
  price: 33.99,
  currency: "GBP",
  imageUrls: ["https://img.test/1.png"],
  categoryId: "20667",
  condition: "NEW",
};

const policies = { fulfillmentPolicyId: "f", paymentPolicyId: "p", returnPolicyId: "r" };

describe("payloads", () => {
  it("builds an inventory item", () => {
    expect(inventoryItemPayload(listing)).toEqual({
      availability: { shipToLocationAvailability: { quantity: 2 } },
      condition: "NEW",
      product: {
        title: "Brewmate Kettle",
        description: "A kettle.",
        aspects: { Brand: ["Brewmate"] },
        imageUrls: ["https://img.test/1.png"],
        brand: "Brewmate",
        mpn: "K17",
        ean: ["5012345678900"],
      },
    });
  });
  it("builds an offer with a two-decimal price string", () => {
    const o = offerPayload(listing, cfg, policies, "wh");
    expect(o).toMatchObject({
      sku: "KETTLE",
      marketplaceId: "EBAY_GB",
      format: "FIXED_PRICE",
      availableQuantity: 2,
      categoryId: "20667",
      merchantLocationKey: "wh",
      pricingSummary: { price: { currency: "GBP", value: "33.99" } },
    });
  });
});

function mockFetch(handler: (url: string, init: RequestInit) => Response | Promise<Response>) {
  return vi.fn(async (url: string | URL | Request, init?: RequestInit) => handler(String(url), init ?? {})) as unknown as typeof fetch;
}

const tokenResponse = () => new Response(JSON.stringify({ access_token: "tok", expires_in: 7200 }), { status: 200 });

describe("EbayClient", () => {
  it("fetches a user token once and sends marketplace headers", async () => {
    const seen: RequestInit[] = [];
    const fetchImpl = mockFetch((url, init) => {
      if (url.includes("/identity/")) return tokenResponse();
      seen.push(init);
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    });
    const client = new EbayClient(cfg, fetchImpl);
    await client.request("GET", "/sell/inventory/v1/offer", { query: { sku: "A" } });
    await client.request("GET", "/sell/inventory/v1/offer", { query: { sku: "B" } });
    expect(fetchImpl).toHaveBeenCalledTimes(3); // 1 token + 2 requests
    const headers = seen[0].headers as Record<string, string>;
    expect(headers.Authorization).toBe("Bearer tok");
    expect(headers["Content-Language"]).toBe("en-GB");
    expect(headers["X-EBAY-C-MARKETPLACE-ID"]).toBe("EBAY_GB");
    expect(String((fetchImpl as unknown as { mock: { calls: unknown[][] } }).mock.calls[0][0])).toContain("api.sandbox.ebay.com");
  });

  it("surfaces eBay error bodies without retrying 4xx", async () => {
    const fetchImpl = mockFetch((url) => {
      if (url.includes("/identity/")) return tokenResponse();
      return new Response(JSON.stringify({ errors: [{ errorId: 25001, message: "Bad", longMessage: "Very bad" }] }), { status: 400 });
    });
    const client = new EbayClient(cfg, fetchImpl);
    await expect(client.request("POST", "/sell/inventory/v1/offer", { body: {} })).rejects.toThrow(/\[25001\] Very bad/);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });
});

describe("Inventory.upsertOffer", () => {
  it("falls back to updating an existing offer on 25002", async () => {
    const calls: string[] = [];
    const fetchImpl = mockFetch((url, init) => {
      if (url.includes("/identity/")) return tokenResponse();
      calls.push(`${init.method} ${new URL(url).pathname}`);
      if (init.method === "POST") {
        return new Response(JSON.stringify({ errors: [{ errorId: 25002, message: "exists", parameters: [{ name: "offerId", value: "OFF1" }] }] }), { status: 400 });
      }
      if (init.method === "GET") return new Response(JSON.stringify({ offers: [{ offerId: "OFF1", marketplaceId: "EBAY_GB" }] }), { status: 200 });
      return new Response("{}", { status: 200 });
    });
    const inv = new Inventory(new EbayClient(cfg, fetchImpl), cfg);
    const id = await inv.upsertOffer(listing, policies, "wh");
    expect(id).toBe("OFF1");
    expect(calls).toEqual(["POST /sell/inventory/v1/offer", "GET /sell/inventory/v1/offer", "PUT /sell/inventory/v1/offer/OFF1"]);
  });
});

describe("EbayApiError", () => {
  it("exposes ids and parameters", () => {
    const e = new EbayApiError(400, [{ errorId: 1, parameters: [{ name: "x", value: "y" }] }], "ctx");
    expect(e.has(1)).toBe(true);
    expect(e.param("x")).toBe("y");
  });
});
