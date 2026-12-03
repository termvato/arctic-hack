// Assumption test: does the number of twins matter? Synthetic recovery: a hidden "true market" drawn from the prior
// generates sales on 5 variants x 3 rounds (n views each); compare held-out prediction error for N = 50, 200, 1000.
// Usage: npx tsx scripts/test-twins.mts [viewsPerVariant]
import type { BuyerType, Twin, Variant } from "../src/contracts";
import { predict, rng, samplePrior, updateWithStats } from "../src/world";
const BT: BuyerType[] = [
  { id: "a", need_id: "n", label: "budget", kind: "human", share: 0.4, wtp_median_cents: 900, wtp_spread: 0.5, cares_about: ["price"], evidence_urls: [] },
  { id: "b", need_id: "n", label: "busy", kind: "human", share: 0.35, wtp_median_cents: 2900, wtp_spread: 0.6, cares_about: ["time"], evidence_urls: [] },
  { id: "c", need_id: "n", label: "agent", kind: "agent", share: 0.25, wtp_median_cents: 1500, wtp_spread: 0.3, cares_about: ["spec"], evidence_urls: [] },
];
const TYPES = ["guide", "template", "checklist", "dataset", "tool"] as const;
const PRICES = [300, 500, 900, 1500, 2900, 4900, 7900];
const mk = (i: number, r: () => number): Variant => ({ id: `v${i}`, tree_id: "t", parent_id: null, generation: 0, product_type: TYPES[i % 5], title: `v${i}`, pitch: "", audience: "", price_cents: PRICES[Math.floor(r() * PRICES.length)], status: "live" } as unknown as Variant);
const views = Number(process.argv[2] ?? 40);
const res: Record<number, number[]> = { 50: [], 200: [], 1000: [] };
const priorErr: number[] = [];
const ms: Record<number, number> = { 50: 0, 200: 0, 1000: 0 };
for (let trial = 0; trial < 12; trial++) {
  const r = rng(1000 + trial);
  const truth = samplePrior(r);
  const rounds = [0, 1, 2].map((g) => Array.from({ length: 5 }, (_, i) => mk(g * 5 + i, r)));
  const test = Array.from({ length: 30 }, (_, i) => mk(100 + i, r));
  const sim = rounds.map((vs) => vs.map((v) => { const p = predict(truth, v, BT); let k = 0; for (let j = 0; j < views; j++) if (r() < p) k++; return { v, k }; }));
  for (const N of [50, 200, 1000]) {
    const rr = rng(7 + trial);
    let twins: Twin[] = Array.from({ length: N }, (_, i) => ({ id: `tw${i}`, tree_id: "t", weight: 1 / N, alive: true, params: samplePrior(rr, (i + 1) % 10 === 0 ? 2 : 1), born_generation: 0, died_generation: null }));
    if (N === 50) priorErr.push(test.reduce((a, v) => a + Math.abs(twins.reduce((s2, t) => s2 + predict(t.params, v, BT) / N, 0) - predict(truth, v, BT)), 0) / test.length);
    const t0 = Date.now();
    sim.forEach((obs, g) => {
      const out = updateWithStats({ twins, buyer_types: BT, variants: obs.map((o) => o.v), generation: g,
        sales: obs.flatMap((o) => Array.from({ length: o.k }, (_, j) => ({ id: `s${g}${o.v.id}${j}`, variant_id: o.v.id, amount_cents: o.v.price_cents, at: "", source: "agent" }))) as never,
        exposures: obs.map((o) => ({ variant_id: o.v.id, source: "agent", views })) as never });
      twins = out.twins;
    });
    ms[N] += Date.now() - t0;
    const alive = twins.filter((t) => t.alive), W = alive.reduce((a, t) => a + t.weight, 0);
    const err = test.reduce((a, v) => a + Math.abs(alive.reduce((s, t) => s + (t.weight / W) * predict(t.params, v, BT), 0) - predict(truth, v, BT)), 0) / test.length;
    res[N].push(err);
  }
}
console.log(`prior only (no data): ${((priorErr.reduce((a, x) => a + x, 0) / priorErr.length) * 100).toFixed(2)} pts; mean true p_buy ${(0).toFixed(0)}`);
const prior = 0;
for (const N of [50, 200, 1000]) {
  const e = res[N], m = e.reduce((a, x) => a + x, 0) / e.length;
  console.log(`N=${N}: held-out |error| ${(m * 100).toFixed(2)} pts (12 markets, ${views} views/variant/round), ${(ms[N] / 12 / 3).toFixed(0)} ms per update`);
}
void prior;
