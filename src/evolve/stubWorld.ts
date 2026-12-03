// STAND-IN world model so evolve runs end to end before Vato's src/world lands. Not the real one.
// Same WorldLane interface: buyer types with a log-normal willingness to pay, 50 twins, score = ensemble mean,
// update = drop twins whose predictions reality contradicts. Deterministic, offline, no LLM calls.
// When src/world exports `worldLane`, evolve's default deps switch to it (one import line in ./index.ts).
import type { BuyerType, Need, Twin, Variant, WorldLane } from "@/contracts";
import { rngFrom, stableId } from "./util";

const TYPE_FIT: Record<Variant["product_type"], number> = { template: 1.1, checklist: 1.0, guide: 0.9, dataset: 0.85, tool: 1.15, other: 0.8 };

function phi(x: number) {
  // standard normal CDF (Abramowitz-Stegun 7.1.26 via erf)
  const t = 1 / (1 + 0.3275911 * Math.abs(x / Math.SQRT2));
  const y = 1 - (((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t) * Math.exp(-(x * x) / 2);
  return x >= 0 ? (1 + y) / 2 : (1 - y) / 2;
}

/** One twin's predicted buy probability for one variant. */
export function twinP(v: Variant, t: Twin, bts: BuyerType[]): number {
  const { wtp_scale = 1, interest = 0.3, elasticity = 1 } = t.params;
  let p = 0;
  for (const b of bts) {
    const median = b.wtp_median_cents * wtp_scale;
    const z = (Math.log(v.price_cents) - Math.log(median)) / (b.wtp_spread * elasticity);
    const audienceFit = v.audience.toLowerCase().includes(b.label.split(" ").pop()!.toLowerCase()) ? 1.3 : 1;
    p += b.share * (1 - phi(z)) * audienceFit;
  }
  return Math.min(0.95, Math.max(0, interest * p * TYPE_FIT[v.product_type]));
}

export const stubWorld: WorldLane = {
  async build(need: Need) {
    const r = rngFrom(`${need.id}|world`);
    const base = [
      { label: "budget freelancers", kind: "human", share: 0.4, wtp: 900, spread: 0.5, cares: ["price"] },
      { label: "busy founders", kind: "human", share: 0.35, wtp: 2500, spread: 0.6, cares: ["time", "trust"] },
      { label: "purchasing agents", kind: "agent", share: 0.25, wtp: 1500, spread: 0.3, cares: ["spec match", "price"] },
    ] as const;
    const buyer_types: BuyerType[] = base.map((b, i) => ({
      id: stableId("bt", need.id, i),
      need_id: need.id,
      label: b.label,
      kind: b.kind,
      share: b.share,
      wtp_median_cents: Math.round(b.wtp * (0.7 + 0.6 * r())),
      wtp_spread: b.spread,
      cares_about: [...b.cares],
      evidence_urls: need.source_url ? [need.source_url] : [],
    }));
    const twins: Twin[] = Array.from({ length: 50 }, (_, i) => ({
      id: stableId("twin", need.tree_id, i),
      tree_id: need.tree_id,
      weight: 1 / 50,
      alive: true,
      params: { wtp_scale: 0.4 + 1.4 * r(), interest: 0.1 + 0.6 * r(), elasticity: 0.6 + 0.8 * r() },
      born_generation: 0,
      died_generation: null,
    }));
    return { buyer_types, twins };
  },

  async score(variants, twins, buyer_types) {
    const alive = twins.filter((t) => t.alive);
    return variants.map((v) => {
      const bts = buyer_types.filter((b) => b.need_id === v.need_id);
      const ps = alive.map((t) => twinP(v, t, bts));
      const mean = ps.reduce((a, b) => a + b, 0) / Math.max(1, ps.length);
      const sd = Math.sqrt(ps.reduce((a, p) => a + (p - mean) ** 2, 0) / Math.max(1, ps.length));
      return { ...v, sim: { p_buy: Number(mean.toFixed(4)), uncertainty: Number(sd.toFixed(4)) } };
    });
  },

  async update({ twins, buyer_types, variants, sales, exposures, generation }) {
    const observed = variants.flatMap((v) => {
      const views = exposures.filter((e) => e.variant_id === v.id).reduce((a, e) => a + e.views, 0);
      if (!views) return [];
      const n = sales.filter((s) => s.variant_id === v.id).length;
      return [{ v, rate: n / views }];
    });
    if (!observed.length) return { twins, error: null };
    const alive = twins.filter((t) => t.alive);
    const errOf = (t: Twin) =>
      observed.reduce((a, o) => a + Math.abs(twinP(o.v, t, buyer_types.filter((b) => b.need_id === o.v.need_id)) - o.rate), 0) / observed.length;
    const before = observed.reduce((a, o) => a + Math.abs((o.v.sim?.p_buy ?? 0) - o.rate), 0) / observed.length;
    // Keep the better 60% of living twins (at least 5): the ones reality contradicts most die.
    const ranked = alive.map((t) => ({ t, e: errOf(t) })).sort((a, b) => a.e - b.e);
    const keep = new Set(ranked.slice(0, Math.max(5, Math.ceil(ranked.length * 0.6))).map((x) => x.t.id));
    const next = twins.map((t) =>
      !t.alive ? t : keep.has(t.id) ? { ...t, weight: 1 / keep.size } : { ...t, alive: false, weight: 0, died_generation: generation },
    );
    return { twins: next, error: Number(before.toFixed(4)) };
  },
};
