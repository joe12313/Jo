import type { Config } from "../config.js";
import { formatPrice } from "../pricing.js";
import type { PreparedListing } from "../types.js";
import type { ListingPolicies } from "./account.js";
import { EbayApiError, type EbayClient } from "./client.js";

/** Inventory API payloads, kept as pure functions so they are easy to test. */

export function inventoryItemPayload(l: PreparedListing) {
  const product: Record<string, unknown> = {
    title: l.copy.title,
    description: l.copy.shortDescription,
    aspects: l.copy.aspects,
    imageUrls: l.imageUrls.slice(0, 24),
  };
  if (l.product.brand) product.brand = l.product.brand;
  if (l.product.model) product.mpn = l.product.model;
  if (l.product.ean?.length) product.ean = l.product.ean.slice(0, 1);
  if (l.product.upc?.length) product.upc = l.product.upc.slice(0, 1);

  return {
    availability: { shipToLocationAvailability: { quantity: l.row.quantity } },
    condition: l.condition,
    product,
  };
}

export function offerPayload(l: PreparedListing, cfg: Config, policies: ListingPolicies, merchantLocationKey: string) {
  return {
    sku: l.sku,
    marketplaceId: cfg.EBAY_MARKETPLACE_ID,
    format: "FIXED_PRICE",
    availableQuantity: l.row.quantity,
    categoryId: l.categoryId,
    listingDescription: l.copy.htmlDescription,
    listingPolicies: policies,
    merchantLocationKey,
    pricingSummary: { price: { currency: l.currency, value: formatPrice(l.price) } },
  };
}

export class Inventory {
  constructor(
    private readonly client: EbayClient,
    private readonly cfg: Config,
  ) {}

  async upsertItem(l: PreparedListing): Promise<void> {
    await this.client.request("PUT", `/sell/inventory/v1/inventory_item/${encodeURIComponent(l.sku)}`, {
      body: inventoryItemPayload(l),
    });
  }

  /** Create the offer, or update the existing one for this SKU + marketplace. */
  async upsertOffer(l: PreparedListing, policies: ListingPolicies, merchantLocationKey: string): Promise<string> {
    const body = offerPayload(l, this.cfg, policies, merchantLocationKey);
    try {
      const { data } = await this.client.request<{ offerId: string }>("POST", "/sell/inventory/v1/offer", { body });
      return data.offerId;
    } catch (err) {
      // 25002 = "Offer entity already exists" — fall through to update.
      if (!(err instanceof EbayApiError) || !err.has(25002)) throw err;
    }
    const existing = await this.findOffer(l.sku);
    if (!existing) throw new Error(`Offer for ${l.sku} reported as existing but could not be found`);
    await this.client.request("PUT", `/sell/inventory/v1/offer/${existing}`, { body });
    return existing;
  }

  async findOffer(sku: string): Promise<string | undefined> {
    const { data } = await this.client.request<{ offers?: Array<{ offerId: string; marketplaceId: string }> }>(
      "GET",
      "/sell/inventory/v1/offer",
      { query: { sku, marketplace_id: this.cfg.EBAY_MARKETPLACE_ID } },
    );
    return data.offers?.find((o) => o.marketplaceId === this.cfg.EBAY_MARKETPLACE_ID)?.offerId ?? data.offers?.[0]?.offerId;
  }

  async publish(offerId: string): Promise<string> {
    const { data } = await this.client.request<{ listingId: string }>("POST", `/sell/inventory/v1/offer/${offerId}/publish`);
    return data.listingId;
  }

  async withdraw(offerId: string): Promise<void> {
    await this.client.request("POST", `/sell/inventory/v1/offer/${offerId}/withdraw`);
  }
}
