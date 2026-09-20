# lister — Amazon catalogue → eBay listings with fresh photos

A small CLI that takes a list of Amazon ASINs, pulls the product data through
Amazon's official **Product Advertising API**, writes original eBay copy and
item specifics with an LLM, produces **new product photos** (yours, AI-cleaned
versions of yours, or AI studio renders), prices the item, and creates and
publishes the listing through eBay's official **Sell APIs**.

```
ASINs (CSV) ─► Amazon PA-API ─► copy + item specifics (OpenAI) ─► price rules
                                        │
                 your photos ──► enhance / generate (OpenAI images) ──► fal.ai hosting
                                        │
                     eBay Taxonomy (category, aspects) ─► Inventory item ─► Offer ─► Publish
```

Everything is idempotent: re-running skips SKUs that are already live, updates
offers that already exist, and records progress in `data/state.json`.

## Before you start: two things to be honest about

1. **eBay's drop-shipping policy.** Listing on eBay and having Amazon ship
   directly to your buyer is against eBay policy and gets accounts restricted.
   This tool is built for the compliant version of the idea: you buy stock
   (from Amazon or anywhere), hold it, and dispatch it yourself. That is also
   why the photo step never copies Amazon's images.
2. **Photos must show what you sell.** `enhance` keeps your own photo's
   product and only cleans the background and lighting. `generate` renders
   from the text brief and is only appropriate for brand-new, boxed items
   where the render is faithful. Review `data/out/<sku>/` before publishing.
   Used items must use real photos on eBay.

## Quick start (no credentials needed)

```bash
cd lister
npm install
cp .env.example .env            # defaults: manual source, sandbox eBay, dry-run friendly
npm run list -- examples/items.csv --dry-run
```

This reads `examples/products.json`, writes template copy, computes prices and
dumps the exact eBay payloads to `data/out/<sku>/listing.json` without calling
any external API. Add `OPENAI_API_KEY` to see AI copy instead of the template.

## Real setup

### 1. Amazon Product Advertising API

- Join Amazon Associates for your marketplace and request PA-API access.
- Put `AMAZON_ACCESS_KEY`, `AMAZON_SECRET_KEY`, `AMAZON_PARTNER_TAG` in `.env`
  and set `PRODUCT_SOURCE=amazon`, `AMAZON_MARKETPLACE=www.amazon.co.uk`
  (other marketplaces are listed in `src/sources/amazon.ts`).

PA-API returns title, bullet features, brand, model, colour/size, EAN/UPC and
the current price. Those identifiers let eBay match your item to its catalogue.

### 2. eBay

1. Create an application at <https://developer.ebay.com/my/keys>. Start with
   the **sandbox** keyset (`EBAY_ENV=sandbox`), then repeat for production.
2. Set `EBAY_CLIENT_ID` / `EBAY_CLIENT_SECRET`.
3. Get a **user refresh token** so the tool can act as your seller account.
   In the developer portal use *User Tokens → Get a Token from eBay via Your
   Application* (or any OAuth authorisation-code flow) with these scopes:

   ```
   https://api.ebay.com/oauth/api_scope
   https://api.ebay.com/oauth/api_scope/sell.inventory
   https://api.ebay.com/oauth/api_scope/sell.account
   ```

   Copy the `refresh_token` (valid ~18 months) into `EBAY_REFRESH_TOKEN`.
4. Make sure your seller account has **business policies** (postage, payment,
   returns) for the marketplace. The tool uses the first of each unless you
   set the `EBAY_*_POLICY_ID` variables.
5. Set `EBAY_LOCATION_POSTCODE` so an inventory location can be created on
   first run (or create one in Seller Hub and set `EBAY_MERCHANT_LOCATION_KEY`).

### 3. Photos

| `PHOTO_MODE` | What happens | Needs |
| --- | --- | --- |
| `local` | Uploads the images in `photos/<sku>/` (or the row's `photos_dir`). | `FAL_KEY` |
| `enhance` | Sends each of your photos through the image model to get a clean white-background studio shot of the *same* item, then uploads. | `OPENAI_API_KEY`, `FAL_KEY` |
| `generate` | No photos yet: renders `PHOTO_COUNT` studio angles from the product brief, then uploads. Falls back to `local` if photos exist. | `OPENAI_API_KEY`, `FAL_KEY` |

Rows with `image_urls` skip all of this and use those URLs directly. Every
uploaded image is also saved to `data/out/<sku>/` for review.

Hosting uses fal.ai storage because the studio app already does; swap
`src/photos/host.ts` for S3 or Cloudinary if you prefer.

### 4. Pricing

`price = source × (1 + PRICE_MARKUP_PERCENT/100) + PRICE_FIXED_FEE`, floored at
`PRICE_MIN`, then rounded up to `x.99` when `PRICE_ROUND_TO_99=true`. A `price`
column in the input overrides the calculation for that row.

## Input file

CSV (header names are case-insensitive; `asin` or `id`) or a JSON array:

| column | meaning |
| --- | --- |
| `asin` | Amazon ASIN, or the product key when `PRODUCT_SOURCE=manual` |
| `sku` | eBay SKU (default: the ASIN, optionally prefixed with `--sku-prefix`) |
| `quantity` | stock you hold |
| `price` | optional override |
| `photos_dir` | optional folder of your photos for this item |
| `image_urls` | optional, `|`-separated hosted URLs; skips the photo step |
| `category_id` | optional eBay category; otherwise eBay's suggestion is used |
| `condition` | `NEW` (default), `LIKE_NEW`, `USED_EXCELLENT`, `USED_GOOD`, `USED_ACCEPTABLE` |

## Commands

```bash
npm run list -- items.csv --dry-run        # prepare only; write payloads, call no eBay write APIs
npm run list -- items.csv --no-publish     # create inventory items + offers, leave unpublished
npm run list -- items.csv                  # publish
npm run list -- items.csv --force          # relist SKUs already marked published
npm run list -- status                     # table of everything processed
npm run list -- withdraw <sku>             # end a live listing (keeps the inventory item)
npm test && npm run typecheck
```

Exit code is 1 if any row failed; failures are recorded in `data/state.json`
with the eBay error text, so a cron job can re-run the same file safely.

## How the pieces fit

```
src/
  index.ts            CLI (commander)
  pipeline.ts         orchestration: load → prepare → inventory → offer → publish
  config.ts           env schema (zod)
  input.ts            CSV/JSON row parsing
  pricing.ts          markup rules
  state.ts            JSON progress store
  sources/amazon.ts   PA-API 5 GetItems with SigV4 signing
  sources/manual.ts   JSON product file
  listing/copy.ts     LLM copywriting + eBay limit enforcement + aspect validation
  photos/             local / enhance / generate + fal hosting
  ebay/client.ts      OAuth (user + app tokens), JSON requests, retries on 5xx only
  ebay/taxonomy.ts    category suggestion, required item specifics
  ebay/account.ts     business policies, merchant location
  ebay/inventory.ts   inventory item / offer / publish / withdraw
```

Guard rails built in: titles capped at 80 characters, aspect values checked
against eBay's allowed lists, any mention of Amazon, ASINs or Prime stripped
from copy, and a `--dry-run` that never touches eBay's write APIs.
