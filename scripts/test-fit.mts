// Assumption test: does a learned audience-fit term predict agent buyers better? Replay one live tree:
// fresh twins from the prior, update on generation g's real outcomes, predict generation g+1. Old model = fit fixed
// at the legacy 0.2; new = fit learned. Usage: npx tsx scripts/test-fit.mts <tree_id>
import type { Twin } from "../src/contracts";
import { load } from "../src/db";
import { logBB, predict, rng, samplePrior, updateWithStats } from "../src/world";
const T = process.argv[2];
const s = load();
const need = s.needs.find((n) => n.tree_id === T)!;
const bt = s.buyer_types.filter((b) => b.need_id === need.id);
const launched = s.variants.filter((v) => v.tree_id === T && v.status !== "sim");
const obs = (id: string) => ({ n: s.exposures.filter((e) => e.variant_id === id).reduce((a, e) => a + e.views, 0), k: s.sales.filter((x) => x.variant_id === id).length });
const gens = [...new Set(launched.map((v) => v.generation))].sort();
for (const learned of [false, true]) {
  let err = 0, ll = 0, cnt = 0;
  for (let seed = 0; seed < 10; seed++) {
    const r = rng(seed + 1);
    let twins: Twin[] = Array.from({ length: 200 }, (_, i) => {
      const params = samplePrior(r, (i + 1) % 10 === 0 ? 2 : 1);
      if (!learned) params.fit = 0.2;
      return { id: `t${i}`, tree_id: T, weight: 1 / 200, alive: true, params, born_generation: 0, died_generation: null };
    });
    for (const g of gens.slice(0, -1)) {
      const vs = launched.filter((v) => v.generation === g);
      twins = updateWithStats({ twins, buyer_types: bt, variants: vs, sales: s.sales, exposures: s.exposures, generation: g }).twins;
      if (!learned) twins = twins.map((t) => ({ ...t, params: { ...t.params, fit: 0.2 } }));
      const alive = twins.filter((t) => t.alive), W = alive.reduce((a, t) => a + t.weight, 0);
      for (const v of launched.filter((x) => x.generation === g + 1)) {
        const { n, k } = obs(v.id);
        if (!n) continue;
        const p = alive.reduce((a, t) => a + (t.weight / W) * predict(t.params, v, bt), 0);
        err += Math.abs(p - k / n); ll += logBB(k, n, p); cnt++;
      }
    }
  }
  console.log(`${learned ? "fit learned  " : "fit fixed 0.2"}: next-generation |error| ${(err / cnt).toFixed(3)}, log-lik per variant ${(ll / cnt).toFixed(3)} (${cnt / 10} variants x 10 seeds)`);
}
