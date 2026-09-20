/** Normalised product record, independent of where it came from. */
export interface Product {
  /** Source identifier, e.g. an Amazon ASIN. */
  sourceId: string;
  title: string;
  brand?: string;
  model?: string;
  features: string[];
  description?: string;
  color?: string;
  size?: string;
  ean?: string[];
  upc?: string[];
  /** Source price in the source currency (e.g. what Amazon charges right now). */
  sourcePrice?: number;
  currency?: string;
  /** Link back to the source page, for your own records only. Never sent to eBay. */
  sourceUrl?: string;
}

/** One row of the input file: what to list and how. */
export interface InputRow {
  /** Amazon ASIN (or, for the manual source, the key of the product in the JSON file). */
  id: string;
  /** eBay SKU. Defaults to a slug derived from the id. */
  sku?: string;
  quantity: number;
  /** Override the computed eBay price. */
  price?: number;
  /** Folder of your own photos for this item. Overrides PHOTOS_DIR/<sku>. */
  photosDir?: string;
  /** Already-hosted image URLs (comma separated in CSV). Skips the photo step. */
  imageUrls?: string[];
  /** eBay category id override. */
  categoryId?: string;
  condition?: "NEW" | "LIKE_NEW" | "USED_EXCELLENT" | "USED_GOOD" | "USED_ACCEPTABLE";
}

/** LLM-written listing copy. */
export interface ListingCopy {
  /** <= 80 characters, eBay hard limit. */
  title: string;
  /** Plain text summary, <= 4000 characters (inventory item limit). */
  shortDescription: string;
  /** HTML body for the offer's listingDescription. */
  htmlDescription: string;
  /** Item specifics, keyed by eBay aspect name. */
  aspects: Record<string, string[]>;
}

export interface PreparedListing {
  row: InputRow;
  product: Product;
  sku: string;
  copy: ListingCopy;
  price: number;
  currency: string;
  imageUrls: string[];
  categoryId: string;
  condition: NonNullable<InputRow["condition"]>;
}

export interface ListingState {
  sku: string;
  sourceId: string;
  offerId?: string;
  listingId?: string;
  status: "prepared" | "inventory" | "offer" | "published" | "failed";
  updatedAt: string;
  error?: string;
}
