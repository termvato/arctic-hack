// Live smoke of the simulated-buyer market: 6 price points of a "Notion invoice template".
//   DATA_SOURCE=live npx tsx --env-file=.env.local scripts/sim-live.ts [n_personas=30] [rounds=2] [seed=1]
// Writes data/sim_live_smoke.json. Never prints keys.
import fs from "node:fs";
import type { BuyerType, Variant } from "../src/contracts";
import { simulateMarket } from "../src/sim-buyers";

const [n = 30, rounds = 2, seed = 1] = process.argv.slice(2).map(Number);

const buyer_types: BuyerType[] = [
  { id: "bt-1", need_id: "n", label: "budget-conscious freelancer", kind: "human", share: 0.4, wtp_median_cents: 900, wtp_spread: 0.5, cares_about: ["price", "simple"], evidence_urls: [] },
  { id: "bt-2", need_id: "n", label: "busy professional", kind: "human", share: 0.35, wtp_median_cents: 2900, wtp_spread: 0.6, cares_about: ["time", "trust", "quality"], evidence_urls: [] },
  { id: "bt-3", need_id: "n", label: "procurement agent", kind: "agent", share: 0.25, wtp_median_cents: 1500, wtp_spread: 0.3, cares_about: ["spec", "price", "speed"], evidence_urls: [] },
];

const base = { tree_id: "smoke", need_id: "n", parent_id: null, generation: 0, product_type: "template" as const, content_md: "", mutation: null, sim: null, status: "sim" as const, creem_product_id: null, checkout_url: null };
const variants: Variant[] = [
  { ...base, id: "eur3", price_cents: 300, title: "Invoice Lite for Notion", pitch: "A one-page Notion invoice log: client, amount, due date, paid. Duplicate and go.", audience: "freelancers just starting out" },
  { ...base, id: "eur9", price_cents: 900, title: "Freelance Invoice Tracker", pitch: "Track every invoice in Notion with overdue flags and a monthly income view.", audience: "solo freelancers" },
  { ...base, id: "eur19", price_cents: 1900, title: "Invoice Tracker Pro", pitch: "Invoices, clients and payments linked in Notion, with reminders and a tax-year summary.", audience: "busy freelancers and consultants" },
  { ...base, id: "eur39", price_cents: 3900, title: "Freelance Finance OS", pitch: "Invoices, expenses and VAT estimates in one Notion workspace, with a setup video.", audience: "established freelancers in the EU" },
  { ...base, id: "eur79", price_cents: 7900, title: "Studio Billing System", pitch: "Multi-client billing for small studios in Notion: retainers, time-to-invoice and cash-flow forecast.", audience: "small agencies and studios" },
  { ...base, id: "eur149", price_cents: 14900, title: "Agency Billing Suite + Setup Call", pitch: "The full Notion billing system plus a 30-minute setup call and lifetime updates.", audience: "agencies with 3+ people" },
];

async function main() {
  const r = await simulateMarket({ variants, buyer_types, n_personas: n, rounds, seed });
  fs.mkdirSync("data", { recursive: true });
  fs.writeFileSync("data/sim_live_smoke.json", JSON.stringify(r, null, 2));
  console.log(`backend ${r.backend}, ${n} personas x ${rounds} rounds, calls ${r.calls}, skipped ${r.skipped}, wall ${(r.ms / 1000).toFixed(1)} s`);
  for (const v of r.per_variant) {
    const price = variants.find((x) => x.id === v.variant_id)!.price_cents / 100;
    const chosen = r.per_persona.filter((p) => p.variant_id === v.variant_id);
    const meanP = chosen.length ? chosen.reduce((a, p) => a + p.p_buy, 0) / chosen.length : 0;
    console.log(`EUR ${String(price).padStart(3)}: views ${String(v.views).padStart(3)}, chosen ${String(chosen.length).padStart(2)}, buys ${String(v.buys).padStart(2)}, buy rate ${(v.views ? (100 * v.buys) / v.views : 0).toFixed(1)}%, mean p_buy when chosen ${meanP.toFixed(2)}`);
  }
  const walk = r.per_persona.filter((p) => p.variant_id === "none").length;
  console.log(`walked away: ${walk}/${r.per_persona.length} decisions; total buys ${r.per_variant.reduce((a, v) => a + v.buys, 0)}`);
  for (const v of r.per_variant) if (v.reasons[0]) console.log(`  ${v.variant_id}: "${v.reasons[0]}"`);
}

main().catch((e) => {
  console.error(String(e));
  process.exit(1);
});
