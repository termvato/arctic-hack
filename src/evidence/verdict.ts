// "Harsh truth": the human-market prediction for an idea. Pure maths, no I/O (the UI and the tests import it).
// Level: recorded human purchases (REES46, src/world/real.ts) or a published category rate (docs/RESEARCH.md).
// Price: the recorded price response, against the median price of competing offers found in the evidence.
// Evidence signals (sentiment shares, price position): a bounded adjustment whose weights come from the blind
// backtest (src/evidence/fit.json, written by scripts/harsh-truth-backtest.mts). If the backtest says the signals do
// not help, their weight is zero and the evidence is shown without moving the number. docs/HARSH_TRUTH.md.
import { REAL } from "@/world/real";
import { betaQuantile } from "@/world";
import { FEATURES, STANCES, type Features, type Fit, type Quoted, type Reason, type Sentiment, type Stance, type Verdict, type VerdictClass } from "./types";
export * from "./types";

export const MIN_RELEVANT = 8; // below this the sentiment is reported as "not enough evidence"
export const MIN_PRICES = 5; // competitor prices needed before price position is used (3 let one stray price double the rate)

/** Counts and shares of stances. Shares are over relevant snippets only (0 when there are none). */
export function aggregate(stances: Stance[]): Sentiment {
  const counts = Object.fromEntries(STANCES.map((s) => [s, 0])) as Record<Stance, number>;
  for (const s of stances) counts[s]++;
  const relevant = stances.length - counts.irrelevant;
  const shares = Object.fromEntries(STANCES.map((s) => [s, s === "irrelevant" || relevant === 0 ? 0 : counts[s] / relevant])) as Record<Stance, number>;
  return { n: stances.length, relevant, counts, shares, enough: relevant >= MIN_RELEVANT };
}

export function median(xs: number[]): number | null {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2;
}

/** Published 12-month conversion rates (Dynamic Yield benchmark, docs/RESEARCH.md source 17). Only the rows verified there. */
export const CATEGORY_RATES: { match: RegExp; label: string; rate: number }[] = [
  { match: /\b(beauty|cosmetic|skincare|skin care|makeup|make-up)\b/i, label: "Beauty and personal care (Dynamic Yield)", rate: 0.0538 },
  { match: /\b(luxury|jewel+ery|jewelry|designer watch)\b/i, label: "Luxury and jewellery (Dynamic Yield)", rate: 0.0069 },
];

/** The human base rate for an idea and where it comes from. */
export function baseRate(idea: string): { rate: number; source: string } {
  const c = CATEGORY_RATES.find((r) => r.match.test(idea));
  return c ? { rate: c.rate, source: c.label } : { rate: REAL.conversion, source: "Recorded shop sessions (REES46, 1.6M product views)" };
}

/** Recorded price response: buy rate changes by (price / reference)^elasticity. Bounded to a factor of 2 either way. */
export function priceFactor(price_cents: number, reference_cents: number | null): number {
  if (!reference_cents || reference_cents <= 0) return 1;
  return Math.min(2, Math.max(0.5, Math.pow(price_cents / reference_cents, REAL.elasticity)));
}

// ---- features and the fitted adjustment ----

/** The evidence signals. Sentiment shares are 0 without enough relevant snippets; price position is log(price / median
 *  competitor price), 0 without at least MIN_PRICES competitor prices. */
export function features(s: Sentiment, price_cents: number, competitor_cents: number[]): Features {
  const m = competitor_cents.length >= MIN_PRICES ? median(competitor_cents) : null;
  const on = s.enough ? 1 : 0;
  return {
    wants: on * s.shares.wants,
    complains: on * s.shares.complains,
    served: on * s.shares.served,
    hostile: on * s.shares.hostile,
    price_position: m ? Math.log(price_cents / m) : 0,
  };
}

export const ADJ_BOUND = Math.log(2); // the evidence can at most halve or double the rate

/** Evidence adjustment to the log rate: weights x standardised signals, bounded. Zero when the backtest gave the signals no weight. */
export function evidenceAdjustment(f: Features, fit: Pick<Fit, "use_evidence" | "means" | "sds" | "weights">): number {
  if (!fit.use_evidence) return 0;
  let z = 0;
  for (const k of FEATURES) z += fit.weights[k] * (fit.sds[k] > 0 ? (f[k] - fit.means[k]) / fit.sds[k] : 0);
  return Math.min(ADJ_BOUND, Math.max(-ADJ_BOUND, z * ADJ_BOUND));
}

export function classify(score: number | null, cuts: Fit["cuts"]): VerdictClass {
  if (score === null || !Number.isFinite(score)) return "unclear";
  return score <= cuts.low ? "weak" : score >= cuts.high ? "chance" : "unclear";
}

// Prices found on the web are in the page's own currency and are not converted: shown as plain numbers.
const amount = (cents: number) => (cents % 100 === 0 || cents >= 10000 ? Math.round(cents / 100).toLocaleString("en-US") : (cents / 100).toFixed(2));
const CLASS_WORD: Record<VerdictClass, string> = { weak: "Likely weak", unclear: "Unclear", chance: "Has a chance" };

/**
 * The verdict. `world_score` is log(price x p_buy) from the market twin built on this evidence, on the same scale as the
 * backtest (null when it could not be built: the class is then "unclear"). 80% range from a beta with REAL.kappa
 * pseudo-visits, the overdispersion fitted on the recorded sessions.
 */
export function verdict(input: {
  idea: string;
  price_cents: number;
  sentiment: Sentiment;
  competitor: { cents: number; url: string; quote: string }[];
  quoted: Quoted[];
  world_score: number | null;
  fit: Fit;
}): Verdict {
  const in_range = input.price_cents >= input.fit.price_range_cents[0] / 2 && input.price_cents <= input.fit.price_range_cents[1] * 2;
  const { idea, price_cents, sentiment: s, competitor, quoted, fit } = input;
  const base = baseRate(idea);
  const prices = competitor.map((c) => c.cents);
  const med = prices.length >= MIN_PRICES ? median(prices) : null;
  const pf = priceFactor(price_cents, med);
  const adj = evidenceAdjustment(features(s, price_cents, prices), fit);
  const rate = Math.min(0.5, base.rate * pf * Math.exp(adj));
  const k = REAL.kappa;
  const lo = betaQuantile(0.1, rate * k, (1 - rate) * k), hi = betaQuantile(0.9, rate * k, (1 - rate) * k);
  // The class is only as good as the launches it was checked on: outside their price range it stays "unclear".
  // The same goes for evidence: every backtested launch had at least MIN_RELEVANT relevant pages.
  const cls = in_range && s.enough ? classify(input.world_score, fit.cuts) : "unclear";

  const first = (st: Stance) => quoted.find((q) => q.stance === st && q.quote) ?? null;
  // Cheaper competitors, the one nearest our price first (a stray low number is the likeliest misread).
  const cheaper = competitor.filter((c) => c.cents < price_cents).sort((a, b) => b.cents - a.cents);
  const fail: Reason[] = [];
  if (!s.enough) fail.push({ text: `Almost nobody is talking about this: ${s.relevant} relevant ${s.relevant === 1 ? "page" : "pages"} found.`, url: null, quote: null });
  if (cheaper.length) fail.push({ text: `${cheaper.length} of ${competitor.length} competing prices found are below yours${med ? ` (median ${amount(Math.round(med))})` : ""}.`, url: cheaper[0].url, quote: cheaper[0].quote });
  if (s.counts.served > 0) { const q = first("served"); fail.push({ text: `${s.counts.served} of ${s.relevant} have the problem and are already served.`, url: q?.url ?? null, quote: q?.quote ?? null }); }
  if (s.counts.hostile > 0) { const q = first("hostile"); fail.push({ text: `${s.counts.hostile} of ${s.relevant} are not interested or hostile.`, url: q?.url ?? null, quote: q?.quote ?? null }); }
  const wq = first("wants"), cq = first("complains");
  const work: Reason | null =
    s.counts.wants > 0 ? { text: `${s.counts.wants} of ${s.relevant} say they want this.`, url: wq?.url ?? null, quote: wq?.quote ?? null }
    : s.counts.complains > 0 ? { text: `${s.counts.complains} of ${s.relevant} complain about what exists.`, url: cq?.url ?? null, quote: cq?.quote ?? null }
    : null;

  const bits: string[] = [];
  if (!in_range) bits.push("price outside the range of the launches we backtested");
  if (!s.enough) bits.push(`not enough evidence, ${s.relevant} relevant ${s.relevant === 1 ? "page" : "pages"}`);
  else bits.push(`of ${s.relevant} relevant pages ${s.counts.wants} ask for it and ${s.counts.served} are already served`);
  if (med) bits.push(`${cheaper.length} of ${prices.length} competing prices are lower (median ${amount(Math.round(med))})`);
  else if (cheaper.length) bits.push(`${cheaper.length} of ${prices.length} competing prices are lower`);
  return {
    cls,
    line: `${CLASS_WORD[cls]}: ${bits.join(", ")}.`,
    per_1000: {
      sales: rate * 1000, lo: lo * 1000, hi: hi * 1000,
      revenue_cents: Math.round(rate * 1000 * price_cents), revenue_lo_cents: Math.round(lo * 1000 * price_cents), revenue_hi_cents: Math.round(hi * 1000 * price_cents),
    },
    in_range, rate, base, price_factor: pf, competitor_median_cents: med === null ? null : Math.round(med), adjustment: adj, world_score: input.world_score,
    fail: fail.slice(0, 3), work,
  };
}
