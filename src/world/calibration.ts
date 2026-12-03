// Honest score of the market twin: predicted sales against actual sales, added up over every visit so far.
// Pure and browser-safe (types only), like real.ts: the dashboard imports this file directly.
import type { GenerationReport } from "@/contracts";

/** Running totals after one generation. `variance` is the binomial variance of the predicted sales count. */
export type CalibrationPoint = { generation: number; views: number; predicted: number; actual: number; variance: number };

export type Calibration = {
  points: CalibrationPoint[]; // one per generation that buyers saw, cumulative
  views: number;
  predicted: number; // sum of (prediction made before the visits) x visits
  actual: number;
  se: number; // one standard error of `predicted`, in sales (binomial: sqrt of the sum of n p (1 - p))
  gap_se: number | null; // (actual - predicted) / se; negative = the twin predicted too many, positive = too few
};

/**
 * Cumulative calibration of one tree from its generation reports. Each row's `predicted_p_buy` was set when the variant
 * was scored, before any buyer saw it, so every term is out of sample. A variant that stays on the shelf is reported
 * again with its running totals; only its new visits and sales are added. A per-generation error at ~20 visits is mostly
 * binomial noise (a perfect model shows ~0.08) and has no sign; this sum keeps the sign and the noise shrinks with visits.
 */
/**
 * One report per (tree, generation). Stored state can hold repeats from before generation runs were guarded (two
 * browsers driving one tree); keep the one with the most visits, the first on a tie. Order of first appearance is kept.
 */
export function uniqueReports(reports: GenerationReport[]): GenerationReport[] {
  const views = (r: GenerationReport) => r.rows.reduce((a, x) => a + x.real_views, 0);
  const best = new Map<string, GenerationReport>();
  for (const r of reports) {
    const key = `${r.tree_id}|${r.generation}`, had = best.get(key);
    if (!had || views(r) > views(had)) best.set(key, r);
  }
  const out: GenerationReport[] = [], done = new Set<string>();
  for (const r of reports) {
    const key = `${r.tree_id}|${r.generation}`;
    if (done.has(key) || best.get(key) !== r) continue;
    done.add(key);
    out.push(r);
  }
  return out;
}

export function calibration(reports: GenerationReport[]): Calibration {
  const counted = new Map<string, { views: number; sales: number }>();
  const points: CalibrationPoint[] = [];
  let views = 0, predicted = 0, actual = 0, variance = 0;
  for (const r of uniqueReports(reports).sort((a, b) => a.generation - b.generation)) {
    let added = 0;
    for (const x of r.rows) {
      const key = `${r.tree_id}|${x.variant_id}`;
      const before = counted.get(key) ?? { views: 0, sales: 0 };
      const n = Math.max(0, x.real_views - before.views), k = Math.max(0, x.real_sales - before.sales);
      counted.set(key, { views: Math.max(before.views, x.real_views), sales: Math.max(before.sales, x.real_sales) });
      if (n <= 0) continue;
      const p = Math.min(1, Math.max(0, x.predicted_p_buy));
      added += n;
      views += n;
      predicted += n * p;
      actual += k;
      variance += n * p * (1 - p);
    }
    if (added > 0) points.push({ generation: r.generation, views, predicted, actual, variance });
  }
  const se = Math.sqrt(variance);
  return { points, views, predicted, actual, se, gap_se: se > 0 ? (actual - predicted) / se : null };
}

/** "twin under-predicts by 41.6 sales (5.4 standard errors)": the gap in plain words, with its sign. */
export function gapText(c: Calibration): string {
  if (c.gap_se == null) return "";
  const gap = c.actual - c.predicted, z = Math.abs(c.gap_se).toFixed(1);
  if (Math.abs(c.gap_se) < 2) return `gap ${gap >= 0 ? "+" : "−"}${Math.abs(gap).toFixed(1)} sales, within noise (${z} standard errors)`;
  return `twin ${gap > 0 ? "under" : "over"}-predicts by ${Math.abs(gap).toFixed(1)} sales (${z} standard errors)`;
}
