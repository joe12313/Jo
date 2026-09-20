import OpenAI from "openai";
import { join } from "node:path";
import type { Config } from "./config.js";
import { ensureMerchantLocation, resolvePolicies, type ListingPolicies } from "./ebay/account.js";
import { EbayClient } from "./ebay/client.js";
import { Inventory, inventoryItemPayload, offerPayload } from "./ebay/inventory.js";
import { Taxonomy } from "./ebay/taxonomy.js";
import { writeCopy, type AspectSpec } from "./listing/copy.js";
import { PhotoPipeline } from "./photos/index.js";
import { computePrice } from "./pricing.js";
import { loadProducts } from "./sources/index.js";
import { StateStore } from "./state.js";
import type { InputRow, PreparedListing, Product } from "./types.js";
import { log, toSku, writeJson } from "./util.js";

export interface RunOptions {
  rows: InputRow[];
  dryRun: boolean;
  /** Stop after creating the offer; do not publish. */
  noPublish: boolean;
  /** Re-process SKUs already marked published. */
  force: boolean;
  skuPrefix: string;
}

export interface RunSummary {
  published: string[];
  prepared: string[];
  skipped: string[];
  failed: Array<{ sku: string; error: string }>;
}

export async function run(cfg: Config, opts: RunOptions): Promise<RunSummary> {
  const summary: RunSummary = { published: [], prepared: [], skipped: [], failed: [] };
  const state = await new StateStore(cfg.STATE_FILE).load();
  const photos = new PhotoPipeline(cfg);
  const openai = cfg.OPENAI_API_KEY ? new OpenAI({ apiKey: cfg.OPENAI_API_KEY }) : undefined;
  if (!openai) log("OPENAI_API_KEY not set: using template copy instead of AI copywriting.");

  // eBay clients are only constructed when we actually need to talk to eBay.
  let ebay: EbayClient | undefined;
  let taxonomy: Taxonomy | undefined;
  let inventory: Inventory | undefined;
  let policies: ListingPolicies | undefined;
  let locationKey: string | undefined;
  const needEbay = () => {
    ebay ??= new EbayClient(cfg);
    taxonomy ??= new Taxonomy(ebay, cfg.EBAY_MARKETPLACE_ID);
    inventory ??= new Inventory(ebay, cfg);
    return { ebay, taxonomy, inventory };
  };

  log(`Loading ${opts.rows.length} product(s) from ${cfg.PRODUCT_SOURCE}…`);
  const products = await loadProducts(cfg, opts.rows.map((r) => r.id));

  for (const row of opts.rows) {
    const sku = row.sku ?? toSku(row.id, opts.skuPrefix);
    log(`\n▶ ${row.id} → ${sku}`);

    const existing = state.get(sku);
    if (existing?.status === "published" && !opts.force) {
      log(`  already published as listing ${existing.listingId}; skipping (use --force to relist)`);
      summary.skipped.push(sku);
      continue;
    }

    const product = products.get(row.id.trim().toUpperCase()) ?? products.get(row.id);
    if (!product) {
      summary.failed.push({ sku, error: "product not found in source" });
      await state.set({ sku, sourceId: row.id, status: "failed", error: "product not found" });
      continue;
    }

    try {
      const listing = await prepare(cfg, { row, sku, product, openai, photos, dryRun: opts.dryRun, taxonomy: () => (cfg.EBAY_CLIENT_ID ? needEbay().taxonomy : undefined) });
      await writeJson(join(cfg.OUT_DIR, sku, "listing.json"), {
        ...listing,
        payloads: {
          inventoryItem: inventoryItemPayload(listing),
          offer: offerPayload(listing, cfg, { fulfillmentPolicyId: "…", paymentPolicyId: "…", returnPolicyId: "…" }, cfg.EBAY_MERCHANT_LOCATION_KEY),
        },
      });
      log(`  title:    ${listing.title()}`);
      log(`  price:    ${listing.currency} ${listing.price.toFixed(2)}${product.sourcePrice ? ` (source ${product.currency ?? ""} ${product.sourcePrice})` : ""}`);
      log(`  category: ${listing.categoryId}`);
      log(`  photos:   ${listing.imageUrls.length}`);
      await state.set({ sku, sourceId: row.id, status: "prepared" });

      if (opts.dryRun) {
        log(`  [dry-run] payloads written to ${join(cfg.OUT_DIR, sku, "listing.json")}`);
        summary.prepared.push(sku);
        continue;
      }

      const { inventory: inv, ebay: client } = needEbay();
      policies ??= await resolvePolicies(client, cfg);
      locationKey ??= await ensureMerchantLocation(client, cfg);

      await inv.upsertItem(listing);
      await state.set({ sku, sourceId: row.id, status: "inventory" });
      const offerId = await inv.upsertOffer(listing, policies, locationKey);
      await state.set({ sku, sourceId: row.id, offerId, status: "offer" });
      log(`  offer ${offerId} ready`);

      if (opts.noPublish) {
        summary.prepared.push(sku);
        continue;
      }
      const listingId = await inv.publish(offerId);
      await state.set({ sku, sourceId: row.id, offerId, listingId, status: "published" });
      log(`  ✔ published: https://www.ebay${cfg.EBAY_ENV === "sandbox" ? ".sandbox" : ""}.co.uk/itm/${listingId}`);
      summary.published.push(sku);
    } catch (err) {
      const message = (err as Error).message;
      console.error(`  ✖ ${message}`);
      summary.failed.push({ sku, error: message });
      await state.set({ sku, sourceId: row.id, offerId: state.get(sku)?.offerId, status: "failed", error: message });
    }
  }
  return summary;
}

interface PrepareDeps {
  row: InputRow;
  sku: string;
  product: Product;
  openai?: OpenAI;
  photos: PhotoPipeline;
  dryRun: boolean;
  taxonomy: () => Taxonomy | undefined;
}

type Prepared = PreparedListing & { title(): string };

async function prepare(cfg: Config, d: PrepareDeps): Promise<Prepared> {
  const { row, sku, product } = d;

  // 1. Category + item specifics
  let categoryId = row.categoryId ?? cfg.EBAY_DEFAULT_CATEGORY_ID;
  let aspects: AspectSpec[] = [];
  const tax = d.taxonomy();
  if (tax) {
    if (!categoryId) {
      const suggestion = await tax.suggestCategory(product.title);
      if (!suggestion) throw new Error("eBay could not suggest a category; set category_id in the input row");
      categoryId = suggestion.categoryId;
      log(`  category suggestion: ${suggestion.name} (${categoryId})`);
    }
    aspects = await tax.aspectsFor(categoryId);
  } else if (!categoryId) {
    if (!d.dryRun) throw new Error("No eBay credentials and no category_id; cannot determine category");
    categoryId = "0"; // placeholder in dry-run without eBay access
  }

  // 2. Copy
  const copy = await writeCopy(d.openai, cfg.OPENAI_TEXT_MODEL, product, aspects);
  const missing = aspects.filter((a) => a.required && !copy.aspects[a.name]).map((a) => a.name);
  if (missing.length) log(`  ⚠ required item specifics not filled: ${missing.join(", ")} (eBay may reject publish)`);

  // 3. Price
  let price = row.price;
  if (price === undefined) {
    if (product.sourcePrice === undefined) throw new Error("No source price available; set price in the input row");
    price = computePrice(product.sourcePrice, {
      markupPercent: cfg.PRICE_MARKUP_PERCENT,
      fixedFee: cfg.PRICE_FIXED_FEE,
      min: cfg.PRICE_MIN,
      roundTo99: cfg.PRICE_ROUND_TO_99,
    });
  }

  // 4. Photos
  const imageUrls = await d.photos.imagesFor(row, sku, product, d.dryRun);
  if (!imageUrls.length && !d.dryRun) throw new Error("listing has no images");

  const listing: PreparedListing = {
    row,
    product,
    sku,
    copy,
    price,
    currency: cfg.EBAY_CURRENCY,
    imageUrls,
    categoryId,
    condition: row.condition ?? "NEW",
  };
  return { ...listing, title: () => copy.title };
}
