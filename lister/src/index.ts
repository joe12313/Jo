#!/usr/bin/env node
import { Command } from "commander";
import { loadConfig } from "./config.js";
import { readInput } from "./input.js";
import { run } from "./pipeline.js";
import { StateStore } from "./state.js";
import { EbayClient } from "./ebay/client.js";
import { Inventory } from "./ebay/inventory.js";

const program = new Command()
  .name("lister")
  .description("Create eBay listings from Amazon catalogue data, with fresh photos, via official APIs.");

program
  .command("list", { isDefault: true })
  .description("Prepare and publish listings from an input CSV/JSON file")
  .argument("<input>", "CSV or JSON file of items (see examples/)")
  .option("--dry-run", "prepare everything and write payloads to data/out, but never call eBay's write APIs", false)
  .option("--no-publish", "create inventory items + offers but do not publish them")
  .option("--force", "re-process SKUs that are already published", false)
  .option("--sku-prefix <prefix>", "prefix for generated SKUs", "")
  .action(async (input: string, opts: { dryRun: boolean; publish: boolean; force: boolean; skuPrefix: string }) => {
    const cfg = loadConfig();
    const rows = await readInput(input);
    const summary = await run(cfg, { rows, dryRun: opts.dryRun, noPublish: !opts.publish, force: opts.force, skuPrefix: opts.skuPrefix });

    console.log("\n──────── summary ────────");
    console.log(`published: ${summary.published.length}  prepared: ${summary.prepared.length}  skipped: ${summary.skipped.length}  failed: ${summary.failed.length}`);
    for (const f of summary.failed) console.log(`  ✖ ${f.sku}: ${f.error}`);
    process.exitCode = summary.failed.length ? 1 : 0;
  });

program
  .command("status")
  .description("Show what has been listed so far")
  .action(async () => {
    const cfg = loadConfig();
    const state = await new StateStore(cfg.STATE_FILE).load();
    const rows = state.all();
    if (!rows.length) return console.log("Nothing listed yet.");
    console.table(rows.map(({ sku, sourceId, status, listingId, offerId, updatedAt, error }) => ({ sku, sourceId, status, listingId, offerId, updatedAt, error })));
  });

program
  .command("withdraw")
  .description("End the live listing for a SKU (keeps the inventory item)")
  .argument("<sku>")
  .action(async (sku: string) => {
    const cfg = loadConfig();
    const state = await new StateStore(cfg.STATE_FILE).load();
    const s = state.get(sku);
    if (!s?.offerId) throw new Error(`No offer recorded for ${sku}`);
    const client = new EbayClient(cfg);
    await new Inventory(client, cfg).withdraw(s.offerId);
    await state.set({ ...s, status: "offer", listingId: undefined });
    console.log(`Withdrawn ${sku} (offer ${s.offerId}).`);
  });

program.parseAsync().catch((err: Error) => {
  console.error(`\n${err.message}`);
  process.exit(1);
});
