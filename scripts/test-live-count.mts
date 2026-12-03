// How many variants would the world model launch on each real tree's latest pool? (pickLive decides; at most 5.)
import { load } from "../src/db";
import { pickLive } from "../src/world";
const s = load();
for (const t of s.trees) {
  const vs = s.variants.filter((v) => v.tree_id === t.id);
  const gen = Math.max(...vs.map((v) => v.generation));
  const pool = vs.filter((v) => v.generation === gen);
  const twins = s.twins.filter((x) => x.tree_id === t.id);
  const bt = s.buyer_types.filter((b) => b.need_id === s.needs.find((n) => n.tree_id === t.id)?.id);
  if (!pool.length || !twins.length) continue;
  const picks = pickLive(pool, twins, bt, 5);
  const want = pickLive(pool, twins, bt, pool.length).length;
  console.log(`${(s.needs.find((n) => n.tree_id === t.id)?.text ?? t.id).slice(0, 50).padEnd(50)} gen ${gen}: pool ${pool.length} -> model wants ${want} for 90% cover, launches ${picks.length} (${picks.map((v) => "€" + v.price_cents / 100).join(", ")})`);
}
