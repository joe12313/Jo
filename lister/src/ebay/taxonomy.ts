import type { AspectSpec } from "../listing/copy.js";
import type { EbayClient } from "./client.js";

/** Taxonomy API: category suggestions + item specifics for a category. */
export class Taxonomy {
  private treeId?: string;
  private aspectCache = new Map<string, AspectSpec[]>();

  constructor(
    private readonly client: EbayClient,
    private readonly marketplaceId: string,
  ) {}

  async categoryTreeId(): Promise<string> {
    if (this.treeId) return this.treeId;
    const { data } = await this.client.request<{ categoryTreeId: string }>(
      "GET",
      "/commerce/taxonomy/v1/get_default_category_tree_id",
      { auth: "app", query: { marketplace_id: this.marketplaceId } },
    );
    return (this.treeId = data.categoryTreeId);
  }

  /** Best-guess leaf category for a title. */
  async suggestCategory(title: string): Promise<{ categoryId: string; name: string } | undefined> {
    const tree = await this.categoryTreeId();
    const { data } = await this.client.request<{
      categorySuggestions?: Array<{ category: { categoryId: string; categoryName: string } }>;
    }>("GET", `/commerce/taxonomy/v1/category_tree/${tree}/get_category_suggestions`, {
      auth: "app",
      query: { q: title.slice(0, 350) },
    });
    const top = data.categorySuggestions?.[0]?.category;
    return top && { categoryId: top.categoryId, name: top.categoryName };
  }

  async aspectsFor(categoryId: string): Promise<AspectSpec[]> {
    const cached = this.aspectCache.get(categoryId);
    if (cached) return cached;
    const tree = await this.categoryTreeId();
    const { data } = await this.client.request<{
      aspects?: Array<{
        localizedAspectName: string;
        aspectConstraint?: { aspectRequired?: boolean; aspectMode?: string };
        aspectValues?: Array<{ localizedValue: string }>;
      }>;
    }>("GET", `/commerce/taxonomy/v1/category_tree/${tree}/get_item_aspects_for_category`, {
      auth: "app",
      query: { category_id: categoryId },
    });
    const specs: AspectSpec[] = (data.aspects ?? []).map((a) => ({
      name: a.localizedAspectName,
      required: !!a.aspectConstraint?.aspectRequired,
      // SELECTION_ONLY aspects must use one of eBay's values; FREE_TEXT may use anything.
      values: a.aspectConstraint?.aspectMode === "SELECTION_ONLY" ? (a.aspectValues ?? []).map((v) => v.localizedValue) : [],
    }));
    // Required aspects first so the LLM prompt sees them prominently; cap the list.
    specs.sort((x, y) => Number(y.required) - Number(x.required));
    const trimmed = specs.slice(0, 40);
    this.aspectCache.set(categoryId, trimmed);
    return trimmed;
  }
}
