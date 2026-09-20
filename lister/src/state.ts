import type { ListingState } from "./types.js";
import { readJson, writeJson } from "./util.js";

/** Tiny JSON store so re-runs are idempotent and resumable. */
export class StateStore {
  private items: Record<string, ListingState> = {};

  constructor(private readonly path: string) {}

  async load(): Promise<this> {
    this.items = await readJson<Record<string, ListingState>>(this.path, {});
    return this;
  }

  get(sku: string): ListingState | undefined {
    return this.items[sku];
  }

  async set(state: Omit<ListingState, "updatedAt">): Promise<void> {
    this.items[state.sku] = { ...state, updatedAt: new Date().toISOString() };
    await writeJson(this.path, this.items);
  }

  all(): ListingState[] {
    return Object.values(this.items);
  }
}
