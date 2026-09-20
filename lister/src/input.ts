import { readFile } from "node:fs/promises";
import { extname } from "node:path";
import { parse } from "csv-parse/sync";
import { z } from "zod";
import type { InputRow } from "./types.js";

const conditionSchema = z.enum(["NEW", "LIKE_NEW", "USED_EXCELLENT", "USED_GOOD", "USED_ACCEPTABLE"]);

const rowSchema = z.object({
  id: z.string().min(1),
  sku: z.string().max(50).optional(),
  quantity: z.coerce.number().int().min(0).default(1),
  price: z.coerce.number().positive().optional(),
  photosDir: z.string().optional(),
  imageUrls: z.array(z.string().url()).optional(),
  categoryId: z.string().optional(),
  condition: conditionSchema.optional(),
});

const blankToUndefined = (v: unknown) => (typeof v === "string" && v.trim() === "" ? undefined : v);

/** Accepts CSV (header row: id,sku,quantity,price,photos_dir,image_urls,category_id,condition) or JSON array. */
export function parseInput(text: string, filename: string): InputRow[] {
  const ext = extname(filename).toLowerCase();
  const records: Record<string, unknown>[] =
    ext === ".json"
      ? (JSON.parse(text) as Record<string, unknown>[])
      : (parse(text, { columns: true, skip_empty_lines: true, trim: true }) as Record<string, unknown>[]);

  return records.map((raw, i) => {
    const r: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(raw)) {
      const key = k.toLowerCase().replace(/[\s_]+(\w)/g, (_, c: string) => c.toUpperCase());
      r[key === "asin" ? "id" : key] = blankToUndefined(v);
    }
    if (typeof r.imageUrls === "string") {
      r.imageUrls = r.imageUrls.split(/[|,]/).map((s) => s.trim()).filter(Boolean);
    }
    const parsed = rowSchema.safeParse(r);
    if (!parsed.success) {
      throw new Error(`Row ${i + 1} of ${filename}: ${parsed.error.issues.map((x) => `${x.path.join(".")} ${x.message}`).join("; ")}`);
    }
    return parsed.data;
  });
}

export async function readInput(file: string): Promise<InputRow[]> {
  return parseInput(await readFile(file, "utf8"), file);
}
