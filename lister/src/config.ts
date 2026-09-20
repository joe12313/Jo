import "dotenv/config";
import { z } from "zod";

const bool = z
  .string()
  .optional()
  .transform((v) => v === "1" || v?.toLowerCase() === "true");

const num = (fallback: number) =>
  z
    .string()
    .optional()
    .transform((v) => (v === undefined || v === "" ? fallback : Number(v)))
    .pipe(z.number().finite());

const schema = z.object({
  // --- Product source --------------------------------------------------
  PRODUCT_SOURCE: z.enum(["amazon", "manual"]).default("amazon"),
  AMAZON_ACCESS_KEY: z.string().optional(),
  AMAZON_SECRET_KEY: z.string().optional(),
  AMAZON_PARTNER_TAG: z.string().optional(),
  /** e.g. www.amazon.co.uk — see sources/amazon.ts for the supported list. */
  AMAZON_MARKETPLACE: z.string().default("www.amazon.co.uk"),
  MANUAL_PRODUCTS_FILE: z.string().default("examples/products.json"),

  // --- eBay ------------------------------------------------------------
  EBAY_ENV: z.enum(["production", "sandbox"]).default("sandbox"),
  EBAY_CLIENT_ID: z.string().optional(),
  EBAY_CLIENT_SECRET: z.string().optional(),
  EBAY_REFRESH_TOKEN: z.string().optional(),
  EBAY_MARKETPLACE_ID: z.string().default("EBAY_GB"),
  EBAY_CONTENT_LANGUAGE: z.string().default("en-GB"),
  EBAY_CURRENCY: z.string().default("GBP"),
  EBAY_MERCHANT_LOCATION_KEY: z.string().default("default-warehouse"),
  EBAY_LOCATION_POSTCODE: z.string().optional(),
  EBAY_LOCATION_COUNTRY: z.string().default("GB"),
  EBAY_FULFILLMENT_POLICY_ID: z.string().optional(),
  EBAY_PAYMENT_POLICY_ID: z.string().optional(),
  EBAY_RETURN_POLICY_ID: z.string().optional(),
  EBAY_DEFAULT_CATEGORY_ID: z.string().optional(),

  // --- Pricing ---------------------------------------------------------
  /** Percentage on top of the source price, e.g. 25 for +25 %. */
  PRICE_MARKUP_PERCENT: num(25),
  /** Flat amount added after markup (covers fees / postage). */
  PRICE_FIXED_FEE: num(2),
  /** Never list below this. */
  PRICE_MIN: num(4.99),
  /** Round to x.99 */
  PRICE_ROUND_TO_99: bool.default("true"),

  // --- Photos ----------------------------------------------------------
  /** local | enhance | generate — see photos/index.ts */
  PHOTO_MODE: z.enum(["local", "enhance", "generate"]).default("local"),
  /** Root folder containing one sub-folder of photos per SKU. */
  PHOTOS_DIR: z.string().default("photos"),
  PHOTO_COUNT: num(3),
  IMAGE_HOST: z.enum(["fal", "none"]).default("fal"),
  FAL_KEY: z.string().optional(),

  // --- OpenAI (copywriting + images) ----------------------------------
  OPENAI_API_KEY: z.string().optional(),
  OPENAI_TEXT_MODEL: z.string().default("gpt-4o"),
  OPENAI_IMAGE_MODEL: z.string().default("gpt-image-2"),

  // --- Misc ------------------------------------------------------------
  STATE_FILE: z.string().default("data/state.json"),
  OUT_DIR: z.string().default("data/out"),
});

export type Config = z.infer<typeof schema>;

let cached: Config | undefined;

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  if (cached && env === process.env) return cached;
  const parsed = schema.safeParse(env);
  if (!parsed.success) {
    const issues = parsed.error.issues
      .map((i) => `  ${i.path.join(".")}: ${i.message}`)
      .join("\n");
    throw new Error(`Invalid configuration:\n${issues}`);
  }
  if (env === process.env) cached = parsed.data;
  return parsed.data;
}

/** Throw a readable error if a set of keys is missing for a given feature. */
export function require<K extends keyof Config>(
  cfg: Config,
  feature: string,
  keys: K[],
): void {
  const missing = keys.filter((k) => !cfg[k]);
  if (missing.length) {
    throw new Error(
      `${feature} needs ${missing.join(", ")} set in the environment (see .env.example).`,
    );
  }
}
