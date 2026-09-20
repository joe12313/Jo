import { createHash, createHmac } from "node:crypto";
import type { Product } from "../types.js";
import { withRetry } from "../util.js";

/**
 * Amazon Product Advertising API 5.0 (the official, ToS-compliant way to read
 * catalogue data). Requires an Amazon Associates account.
 * https://webservices.amazon.com/paapi5/documentation/
 */

interface Marketplace {
  host: string;
  region: string;
}

export const MARKETPLACES: Record<string, Marketplace> = {
  "www.amazon.com": { host: "webservices.amazon.com", region: "us-east-1" },
  "www.amazon.ca": { host: "webservices.amazon.ca", region: "us-east-1" },
  "www.amazon.com.mx": { host: "webservices.amazon.com.mx", region: "us-east-1" },
  "www.amazon.com.br": { host: "webservices.amazon.com.br", region: "us-east-1" },
  "www.amazon.co.uk": { host: "webservices.amazon.co.uk", region: "eu-west-1" },
  "www.amazon.de": { host: "webservices.amazon.de", region: "eu-west-1" },
  "www.amazon.fr": { host: "webservices.amazon.fr", region: "eu-west-1" },
  "www.amazon.es": { host: "webservices.amazon.es", region: "eu-west-1" },
  "www.amazon.it": { host: "webservices.amazon.it", region: "eu-west-1" },
  "www.amazon.nl": { host: "webservices.amazon.nl", region: "eu-west-1" },
  "www.amazon.se": { host: "webservices.amazon.se", region: "eu-west-1" },
  "www.amazon.pl": { host: "webservices.amazon.pl", region: "eu-west-1" },
  "www.amazon.com.au": { host: "webservices.amazon.com.au", region: "us-west-2" },
  "www.amazon.co.jp": { host: "webservices.amazon.co.jp", region: "us-west-2" },
  "www.amazon.in": { host: "webservices.amazon.in", region: "eu-west-1" },
};

const RESOURCES = [
  "ItemInfo.Title",
  "ItemInfo.Features",
  "ItemInfo.ByLineInfo",
  "ItemInfo.ManufactureInfo",
  "ItemInfo.ProductInfo",
  "ItemInfo.ExternalIds",
  "ItemInfo.ContentInfo",
  "Offers.Listings.Price",
  "Offers.Listings.Availability.Type",
];

export interface AmazonCredentials {
  accessKey: string;
  secretKey: string;
  partnerTag: string;
  marketplace: string;
}

export interface SignedRequest {
  url: string;
  headers: Record<string, string>;
  body: string;
}

const sha256 = (data: string | Buffer) => createHash("sha256").update(data).digest("hex");
const hmac = (key: Buffer | string, data: string) => createHmac("sha256", key).update(data).digest();

/**
 * AWS Signature Version 4 for a PA-API JSON POST. Exposed for testing; the
 * `now` argument lets tests pin the timestamp.
 */
export function signRequest(
  creds: AmazonCredentials,
  operation: "GetItems" | "SearchItems",
  payload: unknown,
  now: Date = new Date(),
): SignedRequest {
  const mp = MARKETPLACES[creds.marketplace];
  if (!mp) {
    throw new Error(
      `Unsupported AMAZON_MARKETPLACE "${creds.marketplace}". Known: ${Object.keys(MARKETPLACES).join(", ")}`,
    );
  }
  const service = "ProductAdvertisingAPI";
  const path = `/paapi5/${operation.toLowerCase()}`;
  const target = `com.amazon.paapi5.v1.ProductAdvertisingAPIv1.${operation}`;
  const body = JSON.stringify(payload);

  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, ""); // 20240101T000000Z
  const dateStamp = amzDate.slice(0, 8);

  const headers: Record<string, string> = {
    "content-encoding": "amz-1.0",
    "content-type": "application/json; charset=utf-8",
    host: mp.host,
    "x-amz-date": amzDate,
    "x-amz-target": target,
  };
  const signedHeaderNames = Object.keys(headers).sort();
  const canonicalHeaders = signedHeaderNames.map((h) => `${h}:${headers[h].trim()}\n`).join("");
  const signedHeaders = signedHeaderNames.join(";");

  const canonicalRequest = ["POST", path, "", canonicalHeaders, signedHeaders, sha256(body)].join("\n");
  const scope = `${dateStamp}/${mp.region}/${service}/aws4_request`;
  const stringToSign = ["AWS4-HMAC-SHA256", amzDate, scope, sha256(canonicalRequest)].join("\n");

  const kDate = hmac(`AWS4${creds.secretKey}`, dateStamp);
  const kRegion = hmac(kDate, mp.region);
  const kService = hmac(kRegion, service);
  const kSigning = hmac(kService, "aws4_request");
  const signature = createHmac("sha256", kSigning).update(stringToSign).digest("hex");

  headers.authorization =
    `AWS4-HMAC-SHA256 Credential=${creds.accessKey}/${scope}, ` +
    `SignedHeaders=${signedHeaders}, Signature=${signature}`;

  return { url: `https://${mp.host}${path}`, headers, body };
}

// --- Response shapes (only the bits we read) ------------------------------

interface DisplayValue<T = string> {
  DisplayValue?: T;
}
interface DisplayValues<T = string> {
  DisplayValues?: T[];
}
interface PaapiItem {
  ASIN: string;
  DetailPageURL?: string;
  ItemInfo?: {
    Title?: DisplayValue;
    Features?: DisplayValues;
    ByLineInfo?: { Brand?: DisplayValue; Manufacturer?: DisplayValue };
    ManufactureInfo?: { Model?: DisplayValue; ItemPartNumber?: DisplayValue };
    ProductInfo?: { Color?: DisplayValue; Size?: DisplayValue };
    ExternalIds?: { EANs?: DisplayValues; UPCs?: DisplayValues };
    ContentInfo?: { Edition?: DisplayValue };
  };
  Offers?: {
    Listings?: Array<{
      Price?: { Amount?: number; Currency?: string };
      Availability?: { Type?: string };
    }>;
  };
}
interface PaapiResponse {
  ItemsResult?: { Items?: PaapiItem[] };
  Errors?: Array<{ Code: string; Message: string }>;
}

export function mapItem(item: PaapiItem): Product {
  const info = item.ItemInfo ?? {};
  const listing = item.Offers?.Listings?.[0];
  return {
    sourceId: item.ASIN,
    title: info.Title?.DisplayValue ?? item.ASIN,
    brand: info.ByLineInfo?.Brand?.DisplayValue ?? info.ByLineInfo?.Manufacturer?.DisplayValue,
    model: info.ManufactureInfo?.Model?.DisplayValue ?? info.ManufactureInfo?.ItemPartNumber?.DisplayValue,
    features: info.Features?.DisplayValues ?? [],
    color: info.ProductInfo?.Color?.DisplayValue,
    size: info.ProductInfo?.Size?.DisplayValue,
    ean: info.ExternalIds?.EANs?.DisplayValues,
    upc: info.ExternalIds?.UPCs?.DisplayValues,
    sourcePrice: listing?.Price?.Amount,
    currency: listing?.Price?.Currency,
    sourceUrl: item.DetailPageURL,
  };
}

/** Fetch up to 10 ASINs per call (PA-API limit); batches automatically. */
export async function fetchAmazonProducts(
  creds: AmazonCredentials,
  asins: string[],
  fetchImpl: typeof fetch = fetch,
): Promise<Map<string, Product>> {
  const out = new Map<string, Product>();
  const unique = [...new Set(asins.map((a) => a.trim().toUpperCase()))];

  for (let i = 0; i < unique.length; i += 10) {
    const batch = unique.slice(i, i + 10);
    const payload = {
      ItemIds: batch,
      ItemIdType: "ASIN",
      Resources: RESOURCES,
      PartnerTag: creds.partnerTag,
      PartnerType: "Associates",
      Marketplace: creds.marketplace,
    };

    const data = await withRetry(
      async () => {
        const req = signRequest(creds, "GetItems", payload);
        const res = await fetchImpl(req.url, { method: "POST", headers: req.headers, body: req.body });
        const json = (await res.json()) as PaapiResponse;
        if (!res.ok) {
          const msg = json.Errors?.map((e) => `${e.Code}: ${e.Message}`).join("; ") ?? res.statusText;
          throw new Error(`PA-API ${res.status}: ${msg}`);
        }
        return json;
      },
      { label: "PA-API GetItems" },
    );

    for (const item of data.ItemsResult?.Items ?? []) out.set(item.ASIN, mapItem(item));
    for (const e of data.Errors ?? []) console.warn(`  PA-API warning: ${e.Code} ${e.Message}`);
  }
  return out;
}
