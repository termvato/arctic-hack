// Assumption test: does an independent Claude buyer (no budget from our model) follow the world model's price curve?
// Shows one tree's buyer types to 8 personas per price point on one variant, decides only (no checkout).
// Usage: DATA_SOURCE=live npx tsx scripts/test-agents.mts <tree_id> [perPrice]
import { load } from "../src/db";
import { decide, samplePersona } from "../src/buyers/agent";
import { availableEngines } from "../src/llm";
import { predict, rng } from "../src/world";
const [tree_id, per] = process.argv.slice(2);
const s = load();
const need = s.needs.find((n) => n.tree_id === tree_id)!;
const types = s.buyer_types.filter((b) => b.need_id === need.id);
const base = s.variants.find((v) => v.tree_id === tree_id && v.status !== "sim")!;
const alive = s.twins.filter((t) => t.tree_id === tree_id && t.alive);
const W = alive.reduce((a, t) => a + t.weight, 0);
const r = rng(42);
const n = Number(per ?? 8);
console.log(`variant: ${base.title} | ${base.product_type}`);
const engines = availableEngines();
const personas = Array.from({ length: n }, () => samplePersona(types, r)); // same personas for every engine and price
console.log(`price | ${engines.join(" | ")} | model`);
for (const price of [300, 900, 1900, 3900, 7900]) {
  const v = { ...base, price_cents: price };
  const cols = await Promise.all(engines.map(async (e) => {
    const ds = (await Promise.all(personas.map((p) => decide(v, p, e).catch(() => null)))).filter(Boolean) as { buy: boolean }[];
    return `${ds.filter((d) => d.buy).length}/${ds.length}`;
  }));
  const model = alive.reduce((a, t) => a + (t.weight / W) * predict(t.params, v, types), 0);
  console.log(`€${price / 100} | ${cols.join(" | ")} | ${(model * 100).toFixed(1)}%`);
}
process.exit(0);
