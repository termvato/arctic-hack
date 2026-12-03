// The "Can you beat it?" loop, computed in the browser round by round: PREDICT -> ALLOCATE -> MEASURE -> CORRECT/IMPROVE.
// Pure functions only; the same seed always plays the same run. Nothing is precomputed: `playRound` makes one round.
//
// Browser equivalents (src/world/index.ts imports the database and the LLM client, so the browser cannot load it):
// - `samplePrior`, `rng`, `logBB`: copies of the world model's functions; challengeLoop.test.ts checks them against it.
// - The candidate curves use `predictAt` (twinCurve.ts) with the app's template buyer budgets scaled to the product's
//   middle recorded price (as `budgetsForOffer` does for an offer) and the level prior centred on the cosmetics shop's
//   pooled buy rate M0 = 2.86% (scripts/policy-test-rees46.py), a different shop from the one the prices come from.
// - `allocate` is `allocateVisits` with no floor (the tested rule, docs/LAUNCH_RULE.md): each price's prior is the
//   twin's starting prediction (posterior(): kappa0 clipped to [2, 20] visits) plus every visit so far; both Beta
//   parameters x SHARP; visits in proportion to the share of draws each price wins on revenue.
// - CORRECT reweights the curves by the beta-binomial likelihood of each round's visits (same likelihood and KAPPA
//   as the server twin; reweighting only, no resampling).
// - IMPROVE: a price whose chance of being best falls below DROP_BELOW is dropped and gets no more visitors.
import type { BuyerType } from "@/contracts";
import { predictAt } from "./twinCurve";

export type Level = { price: number; n: number; k: number };

export const ROUNDS = 20, ROUND_SIZE = 100, N_CURVES = 200, DRAWS = 2000;
export const SHARP = 4, KAPPA = 30, KAPPA0_MIN = 2, KAPPA0_CAP = 20, M0 = 0.0286;
export const DROP_BELOW = 0.01, DROP_FROM_ROUND = 3;
const ELASTICITY_REF = 1.5, FIT_MEDIAN = 1.5, INTEREST_LO = 0.01, INTEREST_HI = 0.9, GRID = 41;
const PRODUCT_TYPES = ["guide", "template", "checklist", "dataset", "tool", "other"] as const;

// ---- seeded randomness (copies of src/world/index.ts) ----

export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
}
const mix = (seed: number, salt: number) => (Math.imul((seed ^ Math.imul(salt + 1, 0x9e3779b9)) >>> 0, 0x85ebca6b) ^ salt) >>> 0;
function normal(r: () => number): number {
  const u = Math.max(r(), 1e-12), v = r();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}
function gamma(a: number, r: () => number): number {
  if (a < 1) return gamma(a + 1, r) * Math.pow(r() || 1e-12, 1 / a);
  const d = a - 1 / 3, c = 1 / Math.sqrt(9 * d);
  for (;;) {
    let x = 0, v = 0;
    do { x = normal(r); v = 1 + c * x; } while (v <= 0);
    v = v * v * v;
    if (Math.log(r() || 1e-12) < 0.5 * x * x + d - d * v + d * Math.log(v)) return d * v;
  }
}
const betaDraw = (a: number, b: number, r: () => number) => { const x = gamma(a, r); return x / (x + gamma(b, r)); };
const sigmoid = (x: number) => 1 / (1 + Math.exp(-x));
const logit = (p: number) => Math.log(p / (1 - p));
const clampP = (p: number, eps = 1e-9) => Math.min(1 - eps, Math.max(eps, p));

// ---- likelihood (copy of logBB in src/world/index.ts) ----

const LANCZOS = [0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
function lgamma(x: number): number {
  if (x < 0.5) return Math.log(Math.PI / Math.abs(Math.sin(Math.PI * x))) - lgamma(1 - x);
  x -= 1;
  let a = LANCZOS[0];
  const t = x + 7.5;
  for (let i = 1; i < 9; i++) a += LANCZOS[i] / (x + i);
  return 0.5 * Math.log(2 * Math.PI) + (x + 0.5) * Math.log(t) - t + Math.log(a);
}
const lnBeta = (a: number, b: number) => lgamma(a) + lgamma(b) - lgamma(a + b);
/** Beta-binomial log pmf of k buys in n visits with mean p and overdispersion kappa. */
export function logBB(k: number, n: number, p: number, kappa = KAPPA): number {
  const q = clampP(p, 1e-6), a = kappa * q, b = kappa * (1 - q);
  return lgamma(n + 1) - lgamma(k + 1) - lgamma(n - k + 1) + lnBeta(k + a, n - k + b) - lnBeta(a, b);
}

// ---- PREDICT: the market twin for one product ----

type LevelPrior = { interest_logit: number; wtp_log: number };
/** Copy of samplePrior in src/world/index.ts: one candidate curve's parameters. */
export function samplePrior(r: () => number, widen = 1, level: LevelPrior | null = null): Record<string, number> {
  const lc = (Math.log(INTEREST_LO) + Math.log(INTEREST_HI)) / 2, lh = ((Math.log(INTEREST_HI) - Math.log(INTEREST_LO)) / 2) * widen;
  const params: Record<string, number> = {
    wtp_scale: Math.exp((level?.wtp_log ?? 0) + 0.4 * widen * normal(r)),
    price_elasticity: ELASTICITY_REF * Math.exp(0.3 * widen * normal(r)),
    interest_rate: level ? Math.min(0.95, sigmoid(level.interest_logit + (lh / Math.sqrt(3)) * normal(r))) : Math.min(0.95, Math.exp(lc - lh + r() * 2 * lh)),
  };
  for (const t of PRODUCT_TYPES) params[`aff_${t}`] = Math.exp(0.3 * widen * normal(r));
  params.fit = FIT_MEDIAN * Math.exp(0.6 * widen * normal(r));
  return params;
}

/** The app's template buyer budgets (mockBuyerTypes, no jitter), scaled so their share-weighted geometric mean is `anchor`. */
export function buyerTypes(anchor_cents: number): BuyerType[] {
  const raw = [{ label: "budget-conscious buyer", share: 0.4, wtp: 900, spread: 0.5 }, { label: "busy professional", share: 0.35, wtp: 2900, spread: 0.6 }, { label: "procurement agent", share: 0.25, wtp: 1500, spread: 0.3 }];
  const centre = Math.exp(raw.reduce((a, b) => a + b.share * Math.log(b.wtp), 0));
  return raw.map((b, i) => ({ id: `bt-${i}`, need_id: "challenge", label: b.label, kind: i === 2 ? "agent" : "human", share: b.share, wtp_median_cents: (b.wtp * anchor_cents) / centre, wtp_spread: b.spread, cares_about: [], evidence_urls: [] }));
}

export type Twin = { grid: number[]; ys: number[][]; at: number[][] }; // grid prices ($); ys[c][g], at[c][lane]: buy rate

/** 200 candidate demand curves for this product, every 10th from the 2x-wider (defensive) prior, as in sampleTwins. */
export function buildTwin(levels: readonly Level[], seed: number): Twin {
  const prices = levels.map((l) => l.price), anchor = [...prices].sort((a, b) => a - b)[Math.floor(prices.length / 2)] * 100;
  const terms = buyerTypes(anchor).map((bt) => ({ bt, score: 0.5 }));
  const atAnchor = predictAt({ interest_rate: 1, aff_other: 1, wtp_scale: 1, price_elasticity: ELASTICITY_REF, fit: 0 }, "other", anchor, terms);
  const level = { interest_logit: logit(clampP(M0 / atAnchor)), wtp_log: 0 }; // median curve buys M0 at the middle price
  const lo = Math.min(...prices) * 0.9, hi = Math.max(...prices) * 1.08;
  const grid = Array.from({ length: GRID }, (_, i) => lo + ((hi - lo) * i) / (GRID - 1));
  const r = rng(mix(seed, 0xc0ffee));
  const ys: number[][] = [], at: number[][] = [];
  for (let c = 0; c < N_CURVES; c++) {
    const p = samplePrior(r, (c + 1) % 10 === 0 ? 2 : 1, level);
    ys.push(grid.map((x) => predictAt(p, "other", x * 100, terms)));
    at.push(prices.map((x) => predictAt(p, "other", x * 100, terms)));
  }
  return { grid, ys, at };
}

/** The twin's weighted mean and sd of the buy rate at each price. */
export function twinBelief(twin: Twin, w: readonly number[]): { mean: number[]; sd: number[] } {
  const m = twin.at[0].length, mean = new Array<number>(m).fill(0), sd = new Array<number>(m).fill(0);
  twin.at.forEach((row, c) => row.forEach((p, i) => (mean[i] += w[c] * p)));
  twin.at.forEach((row, c) => row.forEach((p, i) => (sd[i] += w[c] * (p - mean[i]) ** 2)));
  return { mean, sd: sd.map(Math.sqrt) };
}

/** Bayes step: multiply each curve's weight by the likelihood of this round's buys, then normalise to sum 1. */
export function reweight(twin: Twin, w: readonly number[], n: readonly number[], k: readonly number[]): number[] {
  const lw = w.map((x, c) => (x > 0 ? Math.log(x) : -Infinity) + n.reduce((a, ni, i) => (ni > 0 ? a + logBB(k[i], ni, twin.at[c][i]) : a), 0));
  const top = Math.max(...lw);
  const e = lw.map((x) => Math.exp(x - top)), s = e.reduce((a, b) => a + b, 0);
  return e.map((x) => x / s);
}

// ---- ALLOCATE: Thompson sampling on revenue, sharpened ----

export type Beta = { a: number; b: number };
/** The twin's starting prediction as a Beta prior worth kappa0 visits (posterior() in src/world/index.ts). */
export function priorFromTwin(mean: readonly number[], sd: readonly number[]): Beta[] {
  return mean.map((m0, i) => {
    const m = clampP(m0), s = sd[i];
    const k0 = Math.min(KAPPA0_CAP, Math.max(KAPPA0_MIN, s > 0 ? (m * (1 - m)) / (s * s) - 1 : KAPPA0_CAP));
    return { a: k0 * m, b: k0 * (1 - m) };
  });
}

/** Share of `draws` Thompson draws (price x sharpened Beta draw) each open price wins. Closed prices get 0. */
export function chanceBest(prices: readonly number[], post: readonly Beta[], open: readonly boolean[], r: () => number, draws = DRAWS): number[] {
  const wins = new Array<number>(prices.length).fill(0);
  for (let s = 0; s < draws; s++) {
    let best = -1, bestR = -Infinity;
    for (let i = 0; i < prices.length; i++) {
      if (!open[i]) continue;
      const R = prices[i] * betaDraw(SHARP * post[i].a, SHARP * post[i].b, r);
      if (R > bestR) { bestR = R; best = i; }
    }
    if (best >= 0) wins[best]++;
  }
  return wins.map((x) => x / draws);
}

/** Visits in proportion to the chance of being best, largest-remainder rounding: always sums to `total`. */
export function allocate(q: readonly number[], total = ROUND_SIZE): number[] {
  const s = q.reduce((a, b) => a + b, 0);
  const share = s > 0 ? q.map((x) => x / s) : q.map(() => 1 / q.length);
  const exact = share.map((x) => x * total), n = exact.map(Math.floor);
  const order = exact.map((x, i) => [x - Math.floor(x), i]).sort((a, b) => b[0] - a[0] || a[1] - b[1]);
  for (let j = 0, left = total - n.reduce((a, b) => a + b, 0); j < left; j++) n[order[j % order.length][1]]++;
  return n;
}

// ---- the run ----

export type Snap = {
  w: number[]; // curve weights
  n: number[]; k: number[]; // Primordial's visits and buys per price so far
  q: number[]; // chance of being best, used for the next round's visitors
  dropped: number[]; // round a price was dropped in, or 0 while it is open
  prim: number; you: number; best: number; // cumulative revenue ($)
};
export type Visitor = { lane: number; buy: boolean };
export type Round = { r: number; visitors: Visitor[]; visits: number[]; buys: number[]; predicted: number; actual: number; youBuys: number; bestBuys: number; droppedNow: number[] };
export type Run = { seed: number; levels: Level[]; pick: number; bestIdx: number; twin: Twin; prior: Beta[]; snaps: Snap[]; rounds: Round[] };

export const perVisit = (l: Level) => (l.price * l.k) / l.n;
export const bestInHindsight = (levels: readonly Level[]) => { const v = levels.map(perVisit); return v.indexOf(Math.max(...v)); };
export const newSeed = () => (Math.random() * 2 ** 32) >>> 0;

const posteriors = (prior: readonly Beta[], n: readonly number[], k: readonly number[]): Beta[] => prior.map((p, i) => ({ a: p.a + k[i], b: p.b + n[i] - k[i] }));

/** Round 0: the twin's belief before any visit, and the first chance-of-best from its prediction alone. */
export function startRun(levels: readonly Level[], pick: number, seed: number): Run {
  const twin = buildTwin(levels, seed), m = levels.length;
  const w = new Array<number>(N_CURVES).fill(1 / N_CURVES), b = twinBelief(twin, w);
  const prior = priorFromTwin(b.mean, b.sd), zero = new Array<number>(m).fill(0);
  const q = chanceBest(levels.map((l) => l.price), prior, levels.map(() => true), rng(mix(seed, 0)));
  return { seed, levels: [...levels], pick, bestIdx: bestInHindsight(levels), twin, prior, snaps: [{ w, n: zero, k: zero, q, dropped: zero, prim: 0, you: 0, best: 0 }], rounds: [] };
}

/** One round of ROUND_SIZE visitors. Each visitor draws one number u and buys at price i when u < k_i / n_i, so
 *  Primordial, the judge's fixed price and the best price in hindsight see the same visitors. */
export function playRound(run: Run): Run {
  const r = run.rounds.length + 1;
  if (r > ROUNDS) return run;
  const s = run.snaps[r - 1], { levels, twin } = run, m = levels.length;
  const rate = levels.map((l) => l.k / l.n), price = levels.map((l) => l.price);
  const rand = rng(mix(run.seed, r));
  const visits = allocate(s.q);
  const lanes = visits.flatMap((c, i) => new Array<number>(c).fill(i));
  for (let j = lanes.length - 1; j > 0; j--) { const t = Math.floor(rand() * (j + 1)); [lanes[j], lanes[t]] = [lanes[t], lanes[j]]; }
  const buys = new Array<number>(m).fill(0);
  let youBuys = 0, bestBuys = 0;
  const visitors = lanes.map((lane) => {
    const u = rand(), buy = u < rate[lane];
    if (buy) buys[lane]++;
    if (u < rate[run.pick]) youBuys++;
    if (u < rate[run.bestIdx]) bestBuys++;
    return { lane, buy };
  });
  const belief = twinBelief(twin, s.w);
  const predicted = visits.reduce((a, c, i) => a + c * belief.mean[i], 0), actual = buys.reduce((a, b) => a + b, 0);
  const w = reweight(twin, s.w, visits, buys);
  const n = s.n.map((x, i) => x + visits[i]), k = s.k.map((x, i) => x + buys[i]);
  const open = s.dropped.map((d) => d === 0);
  let q = chanceBest(price, posteriors(run.prior, n, k), open, rand);
  const dropped = [...s.dropped], droppedNow: number[] = [];
  if (r >= DROP_FROM_ROUND && r < ROUNDS) {
    const lead = q.indexOf(Math.max(...q));
    q.forEach((x, i) => { if (open[i] && i !== lead && x < DROP_BELOW) { dropped[i] = r; droppedNow.push(i); } });
    if (droppedNow.length) q = chanceBest(price, posteriors(run.prior, n, k), dropped.map((d) => d === 0), rand);
  }
  const snap: Snap = { w, n, k, q, dropped, prim: s.prim + buys.reduce((a, b, i) => a + b * price[i], 0), you: s.you + youBuys * price[run.pick], best: s.best + bestBuys * price[run.bestIdx] };
  return { ...run, snaps: [...run.snaps, snap], rounds: [...run.rounds, { r, visitors, visits, buys, predicted, actual, youBuys, bestBuys, droppedNow }] };
}

/** Plays every remaining round (tests and the end of a skipped run). */
export function playAll(run: Run): Run { let x = run; while (x.rounds.length < ROUNDS) x = playRound(x); return x; }

/** The price Primordial ends on: the highest posterior revenue per visitor among prices still open. */
export function converged(run: Run): number {
  const s = run.snaps[run.snaps.length - 1], post = posteriors(run.prior, s.n, s.k);
  let best = 0, top = -Infinity;
  post.forEach((p, i) => { const v = s.dropped[i] ? -Infinity : (run.levels[i].price * p.a) / (p.a + p.b); if (v > top) { top = v; best = i; } });
  return best;
}

/** The twin's mean absolute error in buy rate against the recorded rates k/n, over the five prices (0.01 = 1 point). */
export function twinError(run: Run, snap: Snap): number {
  const { mean } = twinBelief(run.twin, snap.w);
  return mean.reduce((a, p, i) => a + Math.abs(p - run.levels[i].k / run.levels[i].n), 0) / mean.length;
}

/** Effective number of curves still carrying the twin's belief (1 / sum of squared weights). */
export const effectiveCurves = (w: readonly number[]) => 1 / w.reduce((a, x) => a + x * x, 0);
