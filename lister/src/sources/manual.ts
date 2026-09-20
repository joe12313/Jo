import { readFile } from "node:fs/promises";
import { z } from "zod";
import type { Product } from "../types.js";

/**
 * Manual source: a JSON file of products keyed by id. Useful for testing the
 * pipeline end-to-end without Amazon credentials, or for stock you already
 * have data for.
 */
const productSchema = z.object({
  title: z.string().min(1),
  brand: z.string().optional(),
  model: z.string().optional(),
  features: z.array(z.string()).default([]),
  description: z.string().optional(),
  color: z.string().optional(),
  size: z.string().optional(),
  ean: z.array(z.string()).optional(),
  upc: z.array(z.string()).optional(),
  sourcePrice: z.number().optional(),
  currency: z.string().optional(),
  sourceUrl: z.string().optional(),
});

export async function loadManualProducts(file: string): Promise<Map<string, Product>> {
  const raw = JSON.parse(await readFile(file, "utf8")) as Record<string, unknown>;
  const parsed = z.record(productSchema).parse(raw);
  const out = new Map<string, Product>();
  for (const [id, p] of Object.entries(parsed)) out.set(id, { sourceId: id, ...p });
  return out;
}
