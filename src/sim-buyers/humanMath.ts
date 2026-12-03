// Pure maths for the synthetic-human panel (no LLM client, no file access), so the dashboard can import it.
// Panel, prompts and sampling: ./humans.ts. Method and the sim-to-real check: docs/SYNTHETIC_HUMANS.md.
import type { Variant } from "@/contracts";
import FIT from "./humans.calibration.json";

export type Intent = "buy" | "consider" | "pass";

export type HumanRow = {
  human_id: string;
  engine: string;
  backstory: string;
  in_market: boolean;
  shelf: { variant_id: string; position: number; price_cents: number }[];
  variant_id: string | null; // the version the decision is about (null = walked away from the whole shelf)
  position: number | null;
  price_cents: number | null;
  decision: Intent;
  reason: string; // the person's own free text
  span: string; // the part of `reason` the mapping points at
  span_ok: boolean; // span is in the reason word for word
};

// ---- calibration: synthetic buy rate -> human buy rate ----

const logit = (p: number) => Math.log(p / (1 - p));
const inv = (x: number) => 1 / (1 + Math.exp(-x));
/** Smoothed rate (half a buy, one visit added), so 0 of n has a finite logit. */
export const smooth = (k: number, n: number) => (k + 0.5) / (n + 1);

export type Cell = { syn_k: number; syn_n: number; human_k: number; human_n: number };

/** One number: the shift in log-odds from the synthetic buy rate to the recorded human buy rate. Chosen to maximise
 *  the likelihood of the recorded purchases (k of n per cell) given p = inv(logit(synthetic rate) + offset). */
export function fitOffset(cells: Cell[]): number {
  const ll = (c: number) => cells.reduce((a, x) => {
    const p = inv(logit(smooth(x.syn_k, x.syn_n)) + c);
    return a + x.human_k * Math.log(p) + (x.human_n - x.human_k) * Math.log(1 - p);
  }, 0);
  let lo = -12, hi = 12;
  for (let i = 0; i < 80; i++) {
    const a = lo + (hi - lo) / 3, b = hi - (hi - lo) / 3;
    if (ll(a) < ll(b)) lo = a; else hi = b; // the log-likelihood is concave in the offset
  }
  return (lo + hi) / 2;
}

/** Calibrated human buy rate for a synthetic result of k buys in n people. */
export const calibrate = (k: number, n: number, offset: number) => inv(logit(smooth(k, n)) + offset);

/** Wilson interval for k of n (z = 1.2816: 10th to 90th percentile, the range used elsewhere in the app). */
export function wilson(k: number, n: number, z = 1.2816): [number, number] {
  if (n <= 0) return [0, 1];
  const p = k / n, d = 1 + (z * z) / n, c = p + (z * z) / (2 * n), w = z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n));
  return [Math.max(0, (c - w) / d), Math.min(1, (c + w) / d)];
}

/** Spearman rank correlation (average ranks for ties). null when either side has no variation. */
export function spearman(a: number[], b: number[]): number | null {
  const rank = (xs: number[]) => {
    const idx = xs.map((x, i) => [x, i] as const).sort((p, q) => p[0] - q[0]);
    const out = new Array<number>(xs.length);
    for (let i = 0; i < idx.length; ) {
      let j = i;
      while (j + 1 < idx.length && idx[j + 1][0] === idx[i][0]) j++;
      for (let k = i; k <= j; k++) out[idx[k][1]] = (i + j) / 2 + 1;
      i = j + 1;
    }
    return out;
  };
  const ra = rank(a), rb = rank(b), n = a.length;
  const ma = ra.reduce((s, x) => s + x, 0) / n, mb = rb.reduce((s, x) => s + x, 0) / n;
  let sab = 0, saa = 0, sbb = 0;
  for (let i = 0; i < n; i++) { sab += (ra[i] - ma) * (rb[i] - mb); saa += (ra[i] - ma) ** 2; sbb += (rb[i] - mb) ** 2; }
  return saa > 0 && sbb > 0 ? sab / Math.sqrt(saa * sbb) : null;
}

// ---- how much the synthetic result is allowed to count ----

/** Weight of the synthetic-human result in the human-market prediction, in equivalent visits per version.
 *  cap x level x shape, where cap is the app's existing ceiling for simulated evidence (KAPPA0_CAP = 20 views),
 *  level = 1 when held-out products are predicted exactly and 0 when they are off by 2x or more (median |log ratio|),
 *  shape = the median rank correlation between the synthetic and the recorded price response, floored at 0.05 so a
 *  panel with the right level but no shape still counts for about one visit. */
export function priorVisits(heldOutRatios: number[], medianShape: number | null, cap: number): number {
  if (!heldOutRatios.length) return 0;
  const errs = heldOutRatios.map((r) => Math.abs(Math.log(r))).sort((a, b) => a - b);
  const level = Math.max(0, 1 - errs[Math.floor(errs.length / 2)] / Math.log(2));
  const shape = Math.max(0.05, medianShape ?? 0);
  return Math.round(cap * level * shape * 10) / 10;
}

export type HumanMarket = { rate: number; lo: number; hi: number; prior_visits: number; pilot_visits: number; from: "synthetic humans" | "synthetic humans + pilot ranking" | "pilot ranking" };

/** The human-market prediction for one version: the calibrated synthetic-human result is a prior worth
 *  `cal.prior_visits` visits; the pilot's ranking (agent orders rescaled to the recorded human level, `realRate`) counts
 *  with its own number of visits, so it outweighs the prior after a round or two. Synthetic humans never count as
 *  orders: this number feeds only the "Human market: modelled" line. */
export function humanMarket(est: HumanEstimate | null, pilotRate: number | null, pilotVisits: number, cal: Calibration = CALIBRATION): HumanMarket | null {
  const w = est ? cal.prior_visits || 0 : 0, n = pilotRate === null ? 0 : pilotVisits;
  if (!est || w <= 0) return pilotRate === null ? null : { rate: pilotRate, lo: pilotRate, hi: pilotRate, prior_visits: 0, pilot_visits: n, from: "pilot ranking" };
  const s = est.per_1000.sales / 1000, share = w / (w + n);
  const rate = share * s + (1 - share) * (pilotRate ?? s);
  // The range is the synthetic estimate's range, shrinking as pilot visits take over.
  return { rate, lo: Math.max(0, rate - share * (s - est.per_1000.lo / 1000)), hi: Math.min(1, rate + share * (est.per_1000.hi / 1000 - s)), prior_visits: w, pilot_visits: n, from: n > 0 ? "synthetic humans + pilot ranking" : "synthetic humans" };
}

// ---- the number the app shows ----

export type Calibration = {
  offset: number; // log-odds shift from the synthetic buy rate to the recorded human buy rate
  offset_spread: number; // spread of that shift across products
  engine: string;
  fitted_on: string;
  held_out_ratio: number | null; // median predicted / recorded buy rate on held-out products
  shape_transfers: boolean;
  prior_visits: number; // how many human visits of evidence one version's synthetic result is worth (see priorVisits)
  prior_reason: string;
};
export const CALIBRATION: Calibration = FIT.calibration;

export type HumanEstimate = {
  variant_id: string;
  n: number; // synthetic humans who saw it
  buy: number;
  consider: number;
  pass: number;
  synthetic_rate: number;
  per_1000: { sales: number; lo: number; hi: number }; // calibrated to recorded human purchases
  revenue_per_1000_cents: { mid: number; lo: number; hi: number };
};

/** Calibrated human-market estimate for one version. The range combines the sampling spread of the synthetic count
 *  (Wilson, 10th-90th) with the spread of the offset across held-out products. */
export function estimate(rows: HumanRow[], v: Pick<Variant, "id" | "price_cents">, cal: Calibration = CALIBRATION): HumanEstimate | null {
  const saw = rows.filter((r) => r.shelf.some((s) => s.variant_id === v.id));
  if (!saw.length) return null;
  const n = saw.length;
  const buy = saw.filter((r) => r.decision === "buy" && r.variant_id === v.id).length;
  const consider = saw.filter((r) => r.decision === "consider" && r.variant_id === v.id).length;
  const [wl, wh] = wilson(buy, n);
  const at = (p: number, shift: number) => inv(logit(Math.min(0.995, Math.max(smooth(0, n), p))) + cal.offset + shift);
  const sales = 1000 * calibrate(buy, n, cal.offset), lo = 1000 * at(wl, -cal.offset_spread), hi = 1000 * at(wh, cal.offset_spread);
  return {
    variant_id: v.id, n, buy, consider, pass: n - buy - consider, synthetic_rate: buy / n,
    per_1000: { sales, lo: Math.min(lo, sales), hi: Math.max(hi, sales) },
    revenue_per_1000_cents: { mid: sales * v.price_cents, lo: Math.min(lo, sales) * v.price_cents, hi: Math.max(hi, sales) * v.price_cents },
  };
}

/** Three reasons to show: a buyer, someone considering, someone who passed (in that order when they exist). */
export function threeReasons(rows: HumanRow[]): HumanRow[] {
  const ok = rows.filter((r) => r.reason && r.span_ok && /[.!?]["”’)]?$/.test(r.reason.trim())); // whole answers only, never one cut off mid-sentence
  const pickOne = (d: Intent) => ok.find((r) => r.decision === d);
  const first = [pickOne("buy"), pickOne("consider"), pickOne("pass")].filter((x): x is HumanRow => !!x);
  const rest = ok.filter((r) => !first.includes(r));
  return [...first, ...rest].slice(0, 3);
}

/** Share of choices by shelf position (position bias check; ACES). */
export function byPosition(rows: HumanRow[]): { position: number; shown: number; chosen: number }[] {
  const size = Math.max(0, ...rows.map((r) => r.shelf.length));
  return Array.from({ length: size }, (_, i) => ({
    position: i + 1,
    shown: rows.filter((r) => r.shelf.length > i).length,
    chosen: rows.filter((r) => r.decision !== "pass" && r.position === i + 1).length,
  }));
}

// ---- what the API serves and the tile shows ----

export type PanelFile = {
  tree_id: string;
  generation: number;
  idea: string;
  at: string;
  origin: "live" | "recorded" | "offline";
  engine: string;
  n: number;
  skipped: number;
  calls: number;
  ms: number;
  versions: { id: string; title: string; price_cents: number }[]; // the shelf the panel saw
  rows: HumanRow[];
  calibration: Calibration;
};

/** True when a stored panel is about exactly this shelf (same versions at the same prices). */
export function sameShelf(p: Pick<PanelFile, "versions">, shelf: Pick<Variant, "id" | "price_cents">[]): boolean {
  const key = (xs: { id: string; price_cents: number }[]) => xs.map((x) => `${x.id}:${x.price_cents}`).sort().join(",");
  return key(p.versions) === key(shelf);
}
