// The design of a generation: every version is one combination of levels on four axes (audience, format, pitch angle,
// price). The first generation is a balanced fractional design, so the effect of each axis can be read off a few visits.
import type { Exposure, Sale, Variant } from "@/contracts";
import { rngFrom } from "@/evolve/util";

export const AXES = ["audience", "format", "pitch", "price"] as const;
export type Axis = (typeof AXES)[number];
export type LevelRef = { id: string; label: string };
export type VariantLevels = Record<Axis, LevelRef>;
/** One design row: the index of the chosen level on each axis. */
export type Combo = Record<Axis, number>;

export const levelId = (axis: Axis, label: string) =>
  `${axis}:${label.toLowerCase().replace(/[^a-z0-9€$]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 48) || "x"}`;
export const priceLevel = (cents: number): LevelRef => ({ id: `price:${cents}`, label: `€${cents / 100}` });

/** A variant's levels; variants stored before the design existed get levels read off their fields. */
export function levelsOf(v: Pick<Variant, "audience" | "product_type" | "price_cents" | "levels">): VariantLevels {
  if (v.levels) return v.levels;
  const format = v.product_type === "other" ? "as listed" : v.product_type;
  return { audience: { id: levelId("audience", v.audience), label: v.audience }, format: { id: levelId("format", format), label: format }, pitch: { id: "pitch:as-written", label: "as written" }, price: priceLevel(v.price_cents) };
}

function imbalance(cols: number[][], sizes: number[], n: number): number {
  let cost = 0;
  for (let i = 0; i < cols.length; i++)
    for (let j = i + 1; j < cols.length; j++) {
      const cells = new Array(sizes[i] * sizes[j]).fill(0);
      for (let r = 0; r < n; r++) cells[cols[i][r] * sizes[j] + cols[j][r]]++;
      const e = n / cells.length;
      for (const c of cells) cost += (c - e) ** 2;
    }
  // Repeated rows test the same combination twice; avoid them while the full factorial has room.
  if (n <= sizes.reduce((a, b) => a * b, 1)) {
    const seen = new Map<string, number>();
    for (let r = 0; r < n; r++) {
      const k = cols.map((c) => c[r]).join(",");
      seen.set(k, (seen.get(k) ?? 0) + 1);
    }
    for (const c of seen.values()) cost += 10 * (c - 1);
  }
  return cost;
}

/**
 * Balanced fractional design: n rows over the four axes. Each column holds every level floor(n/s) or ceil(n/s) times
 * (exact by construction); a seeded exchange search then swaps entries within columns until every pair of axes is as
 * close to uniform co-occurrence as it gets (an orthogonal array when one exists), so no axis is confounded with another.
 */
export function balancedDesign(sizes: Combo, n: number, seed: string): Combo[] {
  const s = AXES.map((a) => Math.max(1, sizes[a]));
  let best: { cols: number[][]; cost: number } | null = null;
  for (let restart = 0; restart < 3; restart++) {
    const r = rngFrom(`${seed}|design|${restart}`);
    const cols = s.map((k) => {
      const c = Array.from({ length: n }, (_, i) => i % k);
      for (let i = n - 1; i > 0; i--) {
        const j = Math.floor(r() * (i + 1));
        [c[i], c[j]] = [c[j], c[i]];
      }
      return c;
    });
    let cost = imbalance(cols, s, n);
    for (let pass = 0, improved = true; improved && pass < 40; pass++) {
      improved = false;
      for (let c = 1; c < cols.length; c++) // column 0 stays as shuffled: swaps in the others reach every pairing
        for (let a = 0; a < n; a++)
          for (let b = a + 1; b < n; b++) {
            const col = cols[c];
            if (col[a] === col[b]) continue;
            [col[a], col[b]] = [col[b], col[a]];
            const next = imbalance(cols, s, n);
            if (next < cost - 1e-9) {
              cost = next;
              improved = true;
            } else [col[a], col[b]] = [col[b], col[a]];
          }
    }
    if (!best || cost < best.cost) best = { cols: cols.map((c) => [...c]), cost };
  }
  return Array.from({ length: n }, (_, r) => Object.fromEntries(AXES.map((a, i) => [a, best!.cols[i][r]])) as Combo);
}

/** Visits and buys per variant: agent decisions, or sales with exposures. */
export type Observations =
  | { decisions: { variant_id: string; buy: boolean }[] }
  | { sales: Pick<Sale, "variant_id">[]; exposures: Pick<Exposure, "variant_id" | "views">[] };
export type LevelEffect = LevelRef & { variants: number; visits: number; buys: number; rate: number | null };
/** `spread`: highest minus lowest level buy rate on this axis (the main effect), null with fewer than 2 levels seen. */
export type AxisEffect = { axis: Axis; levels: LevelEffect[]; spread: number | null };
export type AxisEffects = { axes: AxisEffect[]; top: Axis | null; used: number; skipped: number };

/**
 * Main effects per axis: for every level, the visits, buys and buy rate pooled over the versions carrying it. In a
 * balanced design the other axes average out within each level, so the spread compares like with like. Only variants
 * with stored levels count (older ones are `skipped`); levels are sorted by buy rate, best first.
 */
export function axisEffects(variants: Pick<Variant, "id" | "levels">[], obs: Observations): AxisEffects {
  const visits = new Map<string, number>(), buys = new Map<string, number>();
  const add = (m: Map<string, number>, id: string, k: number) => m.set(id, (m.get(id) ?? 0) + k);
  if ("decisions" in obs)
    for (const d of obs.decisions) {
      add(visits, d.variant_id, 1);
      if (d.buy) add(buys, d.variant_id, 1);
    }
  else {
    for (const e of obs.exposures) add(visits, e.variant_id, e.views);
    for (const x of obs.sales) add(buys, x.variant_id, 1);
  }
  const designed = variants.filter((v) => v.levels);
  const axes = AXES.map((axis): AxisEffect => {
    const by = new Map<string, LevelEffect>();
    for (const v of designed) {
      const l = v.levels![axis];
      const e = by.get(l.id) ?? { id: l.id, label: l.label, variants: 0, visits: 0, buys: 0, rate: null };
      e.variants++;
      e.visits += visits.get(v.id) ?? 0;
      e.buys += buys.get(v.id) ?? 0;
      by.set(l.id, e);
    }
    const levels = [...by.values()].map((e) => ({ ...e, rate: e.visits ? e.buys / e.visits : null }));
    levels.sort((a, b) => (b.rate ?? -1) - (a.rate ?? -1) || a.id.localeCompare(b.id));
    const rates = levels.flatMap((e) => (e.rate === null ? [] : [e.rate]));
    return { axis, levels, spread: rates.length >= 2 ? Math.max(...rates) - Math.min(...rates) : null };
  });
  const ranked = axes.filter((a) => (a.spread ?? 0) > 0).sort((a, b) => b.spread! - a.spread!);
  return { axes, top: ranked[0]?.axis ?? null, used: designed.length, skipped: variants.length - designed.length };
}
