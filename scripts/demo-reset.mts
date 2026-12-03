// Demo reset: back up data/state.json, then keep only trees whose products are real CREEM test products
// (drops mock trees and everything that hangs off them). Usage: npx tsx scripts/demo-reset.mts
import fs from "node:fs";
import { AppState } from "../src/contracts";
const raw = fs.readFileSync("data/state.json", "utf8");
const bak = `data/state.backup-${new Date().toISOString().replace(/[:.]/g, "-")}.json`;
fs.writeFileSync(bak, raw);
const s = AppState.parse(JSON.parse(raw));
const real = new Set(s.variants.filter((v) => v.creem_product_id && !v.creem_product_id.startsWith("prod_mock_")).map((v) => v.tree_id));
const keepVar = new Set(s.variants.filter((v) => real.has(v.tree_id)).map((v) => v.id));
const keepNeed = new Set(s.needs.filter((n) => real.has(n.tree_id)).map((n) => n.id));
const out = AppState.parse({
  ...s,
  mode: "live",
  trees: s.trees.filter((t) => real.has(t.id)),
  needs: s.needs.filter((n) => real.has(n.tree_id)),
  buyer_types: s.buyer_types.filter((b) => keepNeed.has(b.need_id)),
  twins: s.twins.filter((t) => real.has(t.tree_id)),
  variants: s.variants.filter((v) => keepVar.has(v.id)),
  sales: s.sales.filter((x) => keepVar.has(x.variant_id)),
  exposures: s.exposures.filter((x) => keepVar.has(x.variant_id)),
  reports: s.reports.filter((r) => real.has(r.tree_id)),
});
fs.writeFileSync("data/state.json", JSON.stringify(out, null, 1));
console.log(`backup ${bak}; kept ${out.trees.length} live trees (${out.trees.map((t) => t.title.slice(0, 30)).join("; ")}), ${out.sales.length} sales`);
