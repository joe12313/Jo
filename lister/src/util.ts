import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname } from "node:path";

/** eBay SKUs: max 50 chars, we keep them to [A-Za-z0-9-_]. */
export function toSku(id: string, prefix = ""): string {
  const slug = id
    .normalize("NFKD")
    .replace(/[^A-Za-z0-9-_]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .toUpperCase();
  return `${prefix}${slug}`.slice(0, 50);
}

/** Trim to `max` on a word boundary where possible. */
export function fitLength(text: string, max: number): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max);
  const lastSpace = cut.lastIndexOf(" ");
  let out = (lastSpace > max * 0.6 ? cut.slice(0, lastSpace) : cut).trim();
  // Don't end on a dangling connector or punctuation ("… Cordless with", "… Kettle,").
  for (let i = 0; i < 3; i++) {
    const next = out.replace(/[\s,;:\-–—&/]+$/, "").replace(/\s+(?:with|and|for|or|of|the|a|an|to|in|on|by|from|plus)$/i, "");
    if (next === out) break;
    out = next;
  }
  return out;
}

/**
 * eBay does not allow references to other marketplaces in a listing, and we
 * never want Amazon boilerplate leaking through. Strip the obvious ones.
 */
export function scrubMarketplaceReferences(text: string): string {
  return text
    .replace(/\bamazon(?:'s|\.com|\.co\.uk|\.de|\.fr|\.es|\.it|\.ca|\.com\.au|\.co\.jp)?\b/gi, "")
    .replace(/\bprime\s+(?:eligible|delivery|shipping)\b/gi, "")
    .replace(/\bASIN\s*:?\s*[A-Z0-9]{10}\b/gi, "")
    .replace(/\b(?:B0|B00)[A-Z0-9]{8}\b/g, "")
    .replace(/\s{2,}/g, " ")
    .replace(/\s+([,.;:!?])/g, "$1")
    .replace(/([,;:])[,;:]+/g, "$1")
    .replace(/[,;:]\s*([.!?])/g, "$1")
    .trim();
}

export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export async function readJson<T>(path: string, fallback: T): Promise<T> {
  try {
    return JSON.parse(await readFile(path, "utf8")) as T;
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") return fallback;
    throw err;
  }
}

export async function writeJson(path: string, value: unknown): Promise<void> {
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, JSON.stringify(value, null, 2) + "\n", "utf8");
}

export function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

/** Retry `fn` on thrown errors with exponential backoff. */
export async function withRetry<T>(
  fn: () => Promise<T>,
  {
    attempts = 3,
    baseMs = 800,
    label = "request",
    shouldRetry = () => true,
  }: { attempts?: number; baseMs?: number; label?: string; shouldRetry?: (err: unknown) => boolean } = {},
): Promise<T> {
  let lastErr: unknown;
  for (let i = 0; i < attempts; i++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      if (!shouldRetry(err)) throw err;
      if (i < attempts - 1) {
        const delay = baseMs * 2 ** i;
        console.warn(`  ${label} failed (${(err as Error).message}); retrying in ${delay}ms`);
        await sleep(delay);
      }
    }
  }
  throw lastErr;
}

export function log(msg: string): void {
  console.log(msg);
}
