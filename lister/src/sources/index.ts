import type { Config } from "../config.js";
import { require as requireKeys } from "../config.js";
import type { Product } from "../types.js";
import { fetchAmazonProducts } from "./amazon.js";
import { loadManualProducts } from "./manual.js";

export async function loadProducts(cfg: Config, ids: string[]): Promise<Map<string, Product>> {
  if (cfg.PRODUCT_SOURCE === "manual") {
    const all = await loadManualProducts(cfg.MANUAL_PRODUCTS_FILE);
    const out = new Map<string, Product>();
    for (const id of ids) {
      const p = all.get(id);
      if (p) out.set(id, p);
    }
    return out;
  }

  requireKeys(cfg, "Amazon PA-API", ["AMAZON_ACCESS_KEY", "AMAZON_SECRET_KEY", "AMAZON_PARTNER_TAG"]);
  return fetchAmazonProducts(
    {
      accessKey: cfg.AMAZON_ACCESS_KEY!,
      secretKey: cfg.AMAZON_SECRET_KEY!,
      partnerTag: cfg.AMAZON_PARTNER_TAG!,
      marketplace: cfg.AMAZON_MARKETPLACE,
    },
    ids,
  );
}
