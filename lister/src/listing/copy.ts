import OpenAI from "openai";
import type { ListingCopy, Product } from "../types.js";
import { escapeHtml, fitLength, scrubMarketplaceReferences } from "../util.js";

export const TITLE_MAX = 80;
export const SHORT_DESCRIPTION_MAX = 4000;

export interface AspectSpec {
  name: string;
  required: boolean;
  /** Allowed values if eBay restricts them (empty = free text). */
  values: string[];
}

/**
 * Deterministic fallback copy, used when no OpenAI key is set or the model
 * call fails. Also the baseline every LLM result is validated against.
 */
export function fallbackCopy(product: Product, aspects: AspectSpec[]): ListingCopy {
  const title = fitLength(scrubMarketplaceReferences([product.brand, product.title].filter(Boolean).join(" ")), TITLE_MAX);
  const features = product.features.map(scrubMarketplaceReferences).filter(Boolean);
  const shortDescription = fitLength(
    [product.title, ...features].map(scrubMarketplaceReferences).join(". "),
    SHORT_DESCRIPTION_MAX,
  );
  const htmlDescription =
    `<h2>${escapeHtml(title)}</h2>` +
    (features.length ? `<ul>${features.map((f) => `<li>${escapeHtml(f)}</li>`).join("")}</ul>` : "") +
    (product.description ? `<p>${escapeHtml(scrubMarketplaceReferences(product.description))}</p>` : "");

  const known: Record<string, string | undefined> = {
    Brand: product.brand,
    Model: product.model,
    MPN: product.model,
    Colour: product.color,
    Color: product.color,
    Size: product.size,
  };
  const out: Record<string, string[]> = {};
  for (const a of aspects) {
    const v = known[a.name];
    if (v) out[a.name] = [v];
  }
  if (product.brand && !out.Brand) out.Brand = [product.brand];
  return { title, shortDescription, htmlDescription, aspects: out };
}

/** Enforce eBay limits and drop aspect values eBay would reject. */
export function sanitiseCopy(copy: ListingCopy, product: Product, aspects: AspectSpec[]): ListingCopy {
  const allowed = new Map(aspects.map((a) => [a.name, a]));
  const cleanAspects: Record<string, string[]> = {};
  for (const [name, values] of Object.entries(copy.aspects ?? {})) {
    const spec = allowed.get(name);
    if (aspects.length && !spec) continue; // unknown aspect for this category
    let vals = (Array.isArray(values) ? values : [values]).map((v) => String(v).trim()).filter(Boolean);
    if (spec?.values.length) {
      const lower = new Map(spec.values.map((v) => [v.toLowerCase(), v]));
      vals = vals.map((v) => lower.get(v.toLowerCase())).filter((v): v is string => !!v);
    }
    if (vals.length) cleanAspects[name] = [...new Set(vals)].slice(0, 30);
  }
  if (product.brand && !cleanAspects.Brand && (!aspects.length || allowed.has("Brand"))) {
    cleanAspects.Brand = [product.brand];
  }
  const title = fitLength(scrubMarketplaceReferences(copy.title || product.title), TITLE_MAX);
  return {
    title,
    shortDescription: fitLength(scrubMarketplaceReferences(copy.shortDescription || title), SHORT_DESCRIPTION_MAX),
    htmlDescription: scrubMarketplaceReferences(copy.htmlDescription || `<p>${escapeHtml(title)}</p>`),
    aspects: cleanAspects,
  };
}

export async function writeCopy(
  openai: OpenAI | undefined,
  model: string,
  product: Product,
  aspects: AspectSpec[],
): Promise<ListingCopy> {
  const base = fallbackCopy(product, aspects);
  if (!openai) return base;

  const aspectGuide = aspects
    .map((a) => `- ${a.name}${a.required ? " (required)" : ""}${a.values.length ? `: one of ${a.values.slice(0, 40).join(" | ")}` : ""}`)
    .join("\n");

  const prompt = `You write eBay listings for a UK seller. Using ONLY the product data below, write original listing copy.

Rules:
- "title": max ${TITLE_MAX} characters, keyword-rich, Brand + product type + key attributes. No ALL CAPS, no emojis, no promotional words like "WOW" or "L@@K".
- "shortDescription": plain text, 2-4 sentences, max 600 characters.
- "htmlDescription": simple HTML (h2, p, ul/li, strong only). Include a features list and a short "What's included" line if the data supports it. No external links, no scripts, no images.
- "aspects": object mapping eBay item specific names to arrays of values. Fill as many of the listed aspects as the data supports; where a list of allowed values is given you MUST pick from it exactly; omit anything you cannot support from the data. Never invent specifications.
- Never mention Amazon, ASINs, Prime, other marketplaces, or "dropshipping".
- Do not claim anything not stated in the product data.

Item specifics for this eBay category:
${aspectGuide || "(none provided; include Brand, Model, Colour where known)"}

Product data (JSON):
${JSON.stringify({ ...product, sourceUrl: undefined }, null, 2)}

Return ONLY a JSON object with keys title, shortDescription, htmlDescription, aspects.`;

  try {
    const res = await openai.chat.completions.create({
      model,
      messages: [{ role: "user", content: prompt }],
      response_format: { type: "json_object" },
      temperature: 0.4,
      max_tokens: 1800,
    });
    const parsed = JSON.parse(res.choices[0]?.message.content ?? "{}") as Partial<ListingCopy>;
    return sanitiseCopy({ ...base, ...parsed, aspects: { ...base.aspects, ...(parsed.aspects ?? {}) } }, product, aspects);
  } catch (err) {
    console.warn(`  copywriting failed (${(err as Error).message}); using fallback copy`);
    return sanitiseCopy(base, product, aspects);
  }
}
