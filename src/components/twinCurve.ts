// The market twin's prediction, for drawing its demand curves in the browser. This is a copy of the pure maths of
// `predict` in src/world/index.ts (that module imports the database and the LLM client, so the browser cannot load it).
// twinCurve.test.ts checks this copy against the original on every run.
import type { BuyerType, Twin, Variant } from "@/contracts";

const ELASTICITY_REF = 1.5, FIT_LEGACY = 0.2;
const STOP = new Set(["buyer", "agent", "user", "people", "owner", "first", "time", "self", "team", "lead", "with", "that", "their"]);
const tokens = (s: string) => s.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length >= 3);

function phi(x: number): number {
  const z = Math.abs(x) / Math.SQRT2;
  const t = 1 / (1 + 0.3275911 * z);
  const y = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-z * z);
  return x >= 0 ? 0.5 * (1 + y) : 0.5 * (1 - y);
}

type Text = Pick<Variant, "title" | "pitch" | "audience" | "product_type">;

/** Everything about a version except its price, worked out once: per buyer type, the share and the fit score. */
export function fitTerms(v: Text, bts: BuyerType[]): { bt: BuyerType; score: number }[] {
  const words = tokens(`${v.title} ${v.pitch} ${v.audience}`);
  const t4 = new Set(words.map((w) => w.slice(0, 4))), t5 = new Set(words.map((w) => w.slice(0, 5)));
  return bts.map((bt) => {
    const hits = bt.cares_about.filter((c) => tokens(c).some((w) => t4.has(w.slice(0, 4)))).length;
    const cares = bt.cares_about.length ? hits / bt.cares_about.length : 0.5;
    const label = tokens(bt.label).filter((w) => w.length >= 4 && !STOP.has(w)).some((w) => t5.has(w.slice(0, 5))) ? 1 : 0;
    return { bt, score: 0.5 * label + 0.5 * cares };
  });
}

/** One twin's chance that a visitor buys this version at this price. */
export function predictAt(params: Record<string, number>, product_type: string, price_cents: number, terms: { bt: BuyerType; score: number }[]): number {
  const interest = params.interest_rate ?? 0.1, aff = params[`aff_${product_type}`] ?? 1, fit = params.fit ?? FIT_LEGACY;
  let p = 0;
  for (const { bt, score } of terms) {
    const median = bt.wtp_median_cents * (params.wtp_scale ?? 1);
    const sigma = bt.wtp_spread * (ELASTICITY_REF / (params.price_elasticity ?? ELASTICITY_REF));
    p += bt.share * interest * aff * (1 - phi((Math.log(price_cents) - Math.log(median)) / sigma)) * Math.exp(fit * (score - 0.5));
  }
  return Math.min(1, Math.max(0, p));
}

export const aliveTwins = (twins: Twin[]) => {
  const alive = twins.filter((t) => t.alive);
  const sum = alive.reduce((a, t) => a + t.weight, 0);
  return alive.map((t) => ({ t, w: sum > 0 ? t.weight / sum : 1 / alive.length }));
};
