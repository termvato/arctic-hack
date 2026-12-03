// Scoring math for the backtest: average ranks, Spearman rho, AUROC (Mann-Whitney), percentile bootstrap, permutation p.
import { hash, rng } from "@/world";

/** 1-based ranks; ties get the average of the ranks they span. */
export function ranks(xs: number[]): number[] {
  const order = xs.map((x, i) => [x, i] as const).sort((a, b) => a[0] - b[0]);
  const r = new Array<number>(xs.length);
  for (let i = 0; i < order.length; ) {
    let j = i;
    while (j + 1 < order.length && order[j + 1][0] === order[i][0]) j++;
    const avg = (i + j) / 2 + 1;
    for (let k = i; k <= j; k++) r[order[k][1]] = avg;
    i = j + 1;
  }
  return r;
}

export function pearson(x: number[], y: number[]): number {
  const n = x.length;
  const mx = x.reduce((a, b) => a + b, 0) / n, my = y.reduce((a, b) => a + b, 0) / n;
  let sxy = 0, sxx = 0, syy = 0;
  for (let i = 0; i < n; i++) {
    sxy += (x[i] - mx) * (y[i] - my);
    sxx += (x[i] - mx) ** 2;
    syy += (y[i] - my) ** 2;
  }
  return sxx > 0 && syy > 0 ? sxy / Math.sqrt(sxx * syy) : NaN;
}

/** Spearman rank correlation: Pearson on average ranks (correct with ties). NaN if either side is constant. */
export function spearman(x: number[], y: number[]): number {
  return pearson(ranks(x), ranks(y));
}

/** AUROC = P(score of a positive > score of a negative), ties count 1/2. NaN without both classes. */
export function auroc(scores: number[], positive: boolean[]): number {
  const pos = scores.filter((_, i) => positive[i]), neg = scores.filter((_, i) => !positive[i]);
  if (!pos.length || !neg.length) return NaN;
  let s = 0;
  for (const p of pos) for (const q of neg) s += p > q ? 1 : p === q ? 0.5 : 0;
  return s / (pos.length * neg.length);
}

export type Interval = { est: number; lo: number; hi: number; n_boot: number };

function quantile(sorted: number[], q: number): number {
  const pos = (sorted.length - 1) * q;
  const i = Math.floor(pos), f = pos - i;
  return i + 1 < sorted.length ? sorted[i] * (1 - f) + sorted[i + 1] * f : sorted[i];
}

/**
 * Percentile bootstrap: resample the n items with replacement `B` times, recompute `stat` on each resample, and return
 * the (1-level)/2 and (1+level)/2 quantiles. Resamples where the stat is NaN (one class missing, constant ranks) are
 * skipped and `n_boot` says how many counted. Seeded, so the same inputs give the same interval.
 */
export function bootstrap(n: number, stat: (idx: number[]) => number, opts: { B?: number; level?: number; seed?: string } = {}): Interval {
  const B = opts.B ?? 2000, level = opts.level ?? 0.9;
  const r = rng(hash(`boot:${opts.seed ?? ""}:${n}`));
  const all = Array.from({ length: n }, (_, i) => i);
  const vals: number[] = [];
  for (let b = 0; b < B; b++) {
    const v = stat(all.map(() => Math.floor(r() * n)));
    if (Number.isFinite(v)) vals.push(v);
  }
  vals.sort((a, b) => a - b);
  const est = stat(all);
  if (!vals.length) return { est, lo: NaN, hi: NaN, n_boot: 0 };
  return { est, lo: quantile(vals, (1 - level) / 2), hi: quantile(vals, (1 + level) / 2), n_boot: vals.length };
}

/** One-sided permutation p-value for Spearman rho > 0: share of label shuffles with rho >= the observed rho. */
export function permutationP(x: number[], y: number[], P = 5000, seed = ""): number {
  const obs = spearman(x, y);
  if (!Number.isFinite(obs)) return NaN;
  const r = rng(hash(`perm:${seed}:${x.length}`));
  const yy = [...y];
  let ge = 0;
  for (let p = 0; p < P; p++) {
    for (let i = yy.length - 1; i > 0; i--) {
      const j = Math.floor(r() * (i + 1));
      [yy[i], yy[j]] = [yy[j], yy[i]];
    }
    if (spearman(x, yy) >= obs - 1e-12) ge++;
  }
  return (ge + 1) / (P + 1);
}

export type MethodScore = {
  spearman: Interval;
  auroc: Interval;
  p_perm: number; // one-sided permutation p for rho > 0
  n: number;
  n_strong: number;
  n_weak: number;
};

/** Score one method: Spearman of its scores against outcome numbers, AUROC strong vs weak (middling left out), 90% bootstrap. */
export function scoreMethod(rows: { score: number; outcome: number; label: "strong" | "middling" | "weak" }[], seed: string): MethodScore {
  const s = rows.map((r) => r.score), o = rows.map((r) => r.outcome);
  const sw = rows.map((r, i) => ({ ...r, i })).filter((r) => r.label !== "middling");
  return {
    spearman: bootstrap(rows.length, (idx) => spearman(idx.map((i) => s[i]), idx.map((i) => o[i])), { seed: `rho:${seed}` }),
    auroc: bootstrap(
      sw.length,
      (idx) => auroc(idx.map((i) => sw[i].score), idx.map((i) => sw[i].label === "strong")),
      { seed: `auc:${seed}` },
    ),
    p_perm: permutationP(s, o, 5000, seed),
    n: rows.length,
    n_strong: rows.filter((r) => r.label === "strong").length,
    n_weak: rows.filter((r) => r.label === "weak").length,
  };
}
