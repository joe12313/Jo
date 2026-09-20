import type { Config } from "../config.js";
import { log } from "../util.js";
import { EbayApiError, type EbayClient } from "./client.js";

export interface ListingPolicies {
  fulfillmentPolicyId: string;
  paymentPolicyId: string;
  returnPolicyId: string;
}

/** Resolve business policies: use configured ids, else the seller's first policy of each type. */
export async function resolvePolicies(client: EbayClient, cfg: Config): Promise<ListingPolicies> {
  const pick = async (kind: "fulfillment" | "payment" | "return", configured?: string): Promise<string> => {
    if (configured) return configured;
    const listKey = `${kind}Policies`;
    const idKey = `${kind}PolicyId`;
    const { data } = await client.request<Record<string, Array<Record<string, string>>>>(
      "GET",
      `/sell/account/v1/${kind}_policy`,
      { query: { marketplace_id: cfg.EBAY_MARKETPLACE_ID } },
    );
    const first = data[listKey]?.[0];
    if (!first) {
      throw new Error(
        `No ${kind} policy found for ${cfg.EBAY_MARKETPLACE_ID}. Create one in Seller Hub (Business policies) or set EBAY_${kind.toUpperCase()}_POLICY_ID.`,
      );
    }
    log(`  using ${kind} policy "${first.name}" (${first[idKey]})`);
    return first[idKey];
  };

  return {
    fulfillmentPolicyId: await pick("fulfillment", cfg.EBAY_FULFILLMENT_POLICY_ID),
    paymentPolicyId: await pick("payment", cfg.EBAY_PAYMENT_POLICY_ID),
    returnPolicyId: await pick("return", cfg.EBAY_RETURN_POLICY_ID),
  };
}

/** Offers need an inventory location. Create a minimal one if it does not exist. */
export async function ensureMerchantLocation(client: EbayClient, cfg: Config): Promise<string> {
  const key = cfg.EBAY_MERCHANT_LOCATION_KEY;
  try {
    await client.request("GET", `/sell/inventory/v1/location/${encodeURIComponent(key)}`);
    return key;
  } catch (err) {
    if (!(err instanceof EbayApiError) || err.status !== 404) throw err;
  }
  if (!cfg.EBAY_LOCATION_POSTCODE) {
    throw new Error(
      `Merchant location "${key}" does not exist. Set EBAY_LOCATION_POSTCODE (and EBAY_LOCATION_COUNTRY) so it can be created, or create it in Seller Hub.`,
    );
  }
  log(`  creating merchant location "${key}"`);
  await client.request("POST", `/sell/inventory/v1/location/${encodeURIComponent(key)}`, {
    body: {
      location: { address: { postalCode: cfg.EBAY_LOCATION_POSTCODE, country: cfg.EBAY_LOCATION_COUNTRY } },
      locationTypes: ["WAREHOUSE"],
      merchantLocationStatus: "ENABLED",
      name: key,
    },
  });
  return key;
}
