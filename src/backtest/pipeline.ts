// Backtest pipeline: for each launch, evidence as of the day before launch -> Need -> world model -> p_buy, plus three
// baselines (naive LLM guess, prior = no evidence, leaky = today's search). Mock and live differ only in `deps`.
import { z } from "zod";
import type { BuyerType, Need, Twin, Variant } from "@/contracts";
import { posterior, worldLane } from "@/world";
import { asOf, type BacktestEvent } from "./events";
import { scoreMethod } from "./score";

// ---- result format (data/backtest.json, GET /api/backtest) ----

const Hit = z.object({ url: z.string(), title: z.string(), query: z.string(), acquired_at: z.string().nullable(), published_at: z.string().nullable() });
const EvidenceOut = z.object({
  source: z.enum(["time-machine", "live-search", "none", "mock"]),
  hits: z.array(Hit),
  own_page: z.object({ url: z.string(), status: z.string(), acquired_at: z.string().nullable() }).nullable(),
  leak_count: z.number().int().nonnegative(), // pages acquired (or, failing that, published) after as_of
  chars: z.number().int().nonnegative(),
});
const Pred = z.object({ p_buy: z.number(), lo: z.number(), hi: z.number(), wtp_median_cents: z.number() });
const Iv = z.object({ est: z.number().nullable(), lo: z.number().nullable(), hi: z.number().nullable(), n_boot: z.number().int() });

export const BacktestResult = z.object({
  generated_at: z.string(),
  mode: z.enum(["mock", "live"]),
  n: z.number().int(),
  as_of_rule: z.string(),
  notes: z.array(z.string()),
  methods: z.array(
    z.object({
      id: z.enum(["world_rpv", "prior_rpv", "leaky_rpv", "naive", "price", "world", "prior", "leaky"]),
      label: z.string(),
      score_is: z.string(),
      spearman: Iv,
      auroc: Iv,
      p_perm: z.number().nullable(),
      leak_count: z.number().int().nonnegative(),
      n_strong: z.number().int(),
      n_weak: z.number().int(),
    }),
  ),
  events: z.array(
    z.object({
      id: z.string(),
      n: z.number().int(),
      name: z.string(),
      url: z.string(),
      launch_date: z.string(),
      as_of: z.string(),
      price_cents: z.number().int(),
      product_type: z.string(),
      pitch: z.string(),
      label: z.enum(["strong", "middling", "weak"]),
      outcome_usd: z.number(),
      outcome_note: z.string(),
      outcome_source: z.string(),
      flags: z.array(z.string()),
      evidence: z.object({ tm: EvidenceOut, leaky: EvidenceOut }),
      world: Pred,
      prior: Pred,
      leaky: Pred,
      naive: z.object({ label: z.enum(["strong", "middling", "weak"]), p_strong: z.number(), p_middling: z.number(), p_weak: z.number(), score: z.number() }),
      recognised: z.object({ known: z.boolean(), note: z.string() }).nullable(),
    }),
  ),
  cost: z.object({
    tm_search: z.number().int(),
    tm_fetch_pages: z.number().int(),
    live_search: z.number().int(),
    keenable_usd: z.number(),
    llm_calls: z.number().int(),
    llm_in_tokens: z.number().int(),
    llm_out_tokens: z.number().int(),
    cache_hits: z.number().int(),
  }),
  wall_s: z.number(),
});
export type BacktestResult = z.infer<typeof BacktestResult>;
type MethodId = BacktestResult["methods"][number]["id"];

// ---- dependencies (mock or live) ----

export type RawEvidence = {
  source: "time-machine" | "live-search" | "none" | "mock";
  hits: (z.infer<typeof Hit> & { snippet?: string })[];
  own_page: { url: string; status: string; acquired_at: string | null; content?: string } | null;
};
export type NaiveGuess = { label: "strong" | "middling" | "weak"; p_strong: number; p_middling: number; p_weak: number };

export interface BacktestDeps {
  mode: "mock" | "live";
  /** Evidence for the event. as_of = null means no time cutoff (today's index): the leaky baseline. */
  evidence(e: BacktestEvent, as_of: string | null): Promise<RawEvidence>;
  build(need: Need): Promise<{ buyer_types: BuyerType[]; twins: Twin[] }>;
  naive(e: BacktestEvent): Promise<NaiveGuess>;
  recognise(e: BacktestEvent): Promise<{ known: boolean; note: string } | null>;
}

// ---- building blocks ----

/** All events share one need id, so every event gets the same twin prior: rank differences come from evidence and price, not seed noise. */
export const NEED_ID = "backtest";
const MAX_EVIDENCE_CHARS = 3500;

/** Evidence text for Need.evidence: one line per hit, then the product's own page if Time Machine had it. */
export function evidenceText(ev: RawEvidence): string | null {
  let text = ev.hits
    .map((h) => `- ${h.title}${h.published_at ? ` (${h.published_at.slice(0, 10)})` : ""}: ${h.url}${h.snippet ? `\n  ${h.snippet.replace(/\s+/g, " ")}` : ""}`)
    .join("\n");
  if (ev.own_page?.status === "ok" && ev.own_page.content) text += `\n\nThe product's own page at that time:\n${ev.own_page.content}`;
  text = text.trim();
  return text ? text.slice(0, MAX_EVIDENCE_CHARS) : null;
}

export function makeNeed(e: BacktestEvent, evidence: string | null): Need {
  return {
    id: NEED_ID,
    tree_id: "backtest",
    text: `${e.pitch} (for ${e.audience})`,
    source_url: null,
    origin: "founder",
    created_at: `${e.launch_date}T00:00:00Z`,
    evidence,
  };
}

/** The product as it actually launched, at its actual price. */
export function makeVariant(e: BacktestEvent): Variant {
  return {
    id: `bt-${e.id}`,
    tree_id: "backtest",
    need_id: NEED_ID,
    parent_id: null,
    generation: 0,
    product_type: e.product_type,
    title: e.name,
    pitch: e.pitch,
    price_cents: e.price_cents,
    audience: e.audience,
    content_md: "",
    mutation: null,
    sim: null,
    status: "sim",
    creem_product_id: null,
    checkout_url: null,
  };
}

/** Pages acquired after as_of (published_at when acquired_at is missing). Must be 0 for Time Machine evidence. */
export function leakCount(ev: RawEvidence, as_of: string): number {
  const t = Date.parse(as_of);
  const late = (a: string | null, p: string | null) => {
    const x = a ?? p;
    return x !== null && Date.parse(x) > t;
  };
  return ev.hits.filter((h) => late(h.acquired_at, h.published_at)).length + (ev.own_page && late(ev.own_page.acquired_at, null) ? 1 : 0);
}

async function predictFor(deps: BacktestDeps, e: BacktestEvent, evidence: string | null) {
  const { buyer_types, twins } = await deps.build(makeNeed(e, evidence));
  const v = makeVariant(e);
  const [scored] = await worldLane.score([v], twins, buyer_types);
  const post = posterior(v, twins, buyer_types);
  const wtp = buyer_types.reduce((a, b) => a + b.share * b.wtp_median_cents, 0);
  return { p_buy: scored.sim!.p_buy, lo: post.lo, hi: post.hi, wtp_median_cents: Math.round(wtp) };
}

function evOut(ev: RawEvidence, as_of: string): z.infer<typeof EvidenceOut> {
  return {
    source: ev.source,
    hits: ev.hits.map((h) => ({ url: h.url, title: h.title, query: h.query, acquired_at: h.acquired_at, published_at: h.published_at })),
    own_page: ev.own_page ? { url: ev.own_page.url, status: ev.own_page.status, acquired_at: ev.own_page.acquired_at } : null,
    leak_count: leakCount(ev, as_of),
    chars: evidenceText(ev)?.length ?? 0,
  };
}

async function pool<T, R>(items: T[], limit: number, fn: (t: T) => Promise<R>): Promise<R[]> {
  const out = new Array<R>(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (next < items.length) {
        const i = next++;
        out[i] = await fn(items[i]);
      }
    }),
  );
  return out;
}

const fin = (x: number) => (Number.isFinite(x) ? x : null);

/** Run the whole backtest. `cost` and `wall_s` are filled by the caller (they depend on the live clients). */
export async function runBacktest(events: BacktestEvent[], deps: BacktestDeps, opts: { concurrency?: number; generated_at?: string } = {}) {
  const rows = await pool(events, opts.concurrency ?? 4, async (e) => {
    const as_of = asOf(e);
    const [tmEv, leakyEv] = await Promise.all([deps.evidence(e, as_of), deps.evidence(e, null)]);
    const [world, prior, leaky, naiveG, recognised] = await Promise.all([
      predictFor(deps, e, evidenceText(tmEv)),
      predictFor(deps, e, null),
      predictFor(deps, e, evidenceText(leakyEv)),
      deps.naive(e),
      deps.recognise(e),
    ]);
    return {
      id: e.id, n: e.n, name: e.name, url: e.url, launch_date: e.launch_date, as_of,
      price_cents: e.price_cents, product_type: e.product_type, pitch: e.pitch, label: e.label,
      outcome_usd: e.outcome_usd, outcome_note: e.outcome_note, outcome_source: e.outcome_source, flags: e.flags,
      evidence: { tm: evOut(tmEv, as_of), leaky: evOut(leakyEv, as_of) },
      world, prior, leaky,
      naive: { ...naiveG, score: naiveG.p_strong + 0.5 * naiveG.p_middling },
      recognised,
    };
  });

  type Row = (typeof rows)[number];
  const tmLeaks = (r: Row) => r.evidence.tm.leak_count, liveLeaks = (r: Row) => r.evidence.leaky.leak_count, none = () => 0;
  const defs: { id: MethodId; label: string; score_is: string; get: (r: Row) => number; leaks: (r: Row) => number }[] = [
    { id: "world_rpv", label: "World model + Time Machine evidence", score_is: "price x p_buy (revenue per view)", get: (r) => r.price_cents * r.world.p_buy, leaks: tmLeaks },
    { id: "prior_rpv", label: "Prior: world model, no evidence", score_is: "price x p_buy", get: (r) => r.price_cents * r.prior.p_buy, leaks: none },
    { id: "leaky_rpv", label: "Leaky: world model + today's search (no cutoff)", score_is: "price x p_buy", get: (r) => r.price_cents * r.leaky.p_buy, leaks: liveLeaks },
    { id: "naive", label: "Naive LLM guess (Haiku, one prompt)", score_is: "P(strong) + P(middling)/2", get: (r) => r.naive.score, leaks: none },
    { id: "price", label: "Price alone (sanity check)", score_is: "launch price", get: (r) => r.price_cents, leaks: none },
    { id: "world", label: "World model + Time Machine, p_buy only", score_is: "p_buy", get: (r) => r.world.p_buy, leaks: tmLeaks },
    { id: "prior", label: "Prior, p_buy only", score_is: "p_buy", get: (r) => r.prior.p_buy, leaks: none },
    { id: "leaky", label: "Leaky, p_buy only", score_is: "p_buy", get: (r) => r.leaky.p_buy, leaks: liveLeaks },
  ];
  const methods = defs.map((d) => {
    const s = scoreMethod(rows.map((r) => ({ score: d.get(r), outcome: r.outcome_usd, label: r.label })), d.id);
    return {
      id: d.id, label: d.label, score_is: d.score_is,
      spearman: { est: fin(s.spearman.est), lo: fin(s.spearman.lo), hi: fin(s.spearman.hi), n_boot: s.spearman.n_boot },
      auroc: { est: fin(s.auroc.est), lo: fin(s.auroc.lo), hi: fin(s.auroc.hi), n_boot: s.auroc.n_boot },
      p_perm: fin(s.p_perm),
      leak_count: rows.reduce((a, r) => a + d.leaks(r), 0),
      n_strong: s.n_strong, n_weak: s.n_weak,
    };
  });

  return {
    generated_at: opts.generated_at ?? new Date().toISOString(),
    mode: deps.mode,
    n: rows.length,
    as_of_rule: "as_of = launch_date - 1 day, 00:00 UTC; Time Machine returns only pages acquired at or before as_of",
    notes: [
      `n = ${rows.length} launches (${methods[0].n_strong} strong, ${methods[0].n_weak} weak): intervals are wide; at n = 19 a Spearman 95% CI is about +-0.4.`,
      "Primary score is price x p_buy (predicted revenue per view; views are unknown), as in docs/research/prediction-methods.md section 5. p_buy-only rows are shown too.",
      "Spearman is against outcome_usd (revenue in roughly the first 30-60 days, self-reported for most rows); AUROC is strong vs weak, middling left out.",
      "Intervals: 90% percentile bootstrap over launches (2,000 resamples). p_perm: one-sided permutation p for rho > 0.",
      "All events share one twin prior, so rank differences come from evidence-built buyer types and the launch price.",
      "The LLM's own memory can still leak: `recognised` records whether Haiku says it knows the product.",
      (() => {
        const w = methods.find((m) => m.id === "world_rpv")!, p = methods.find((m) => m.id === "prior_rpv")!;
        const d = (w.spearman.est ?? NaN) - (p.spearman.est ?? NaN);
        return `Evidence vs prior: Spearman ${w.spearman.est?.toFixed(2)} vs ${p.spearman.est?.toFixed(2)} (difference ${d.toFixed(2)}); at n = 19 a difference under ~0.3 is noise.`;
      })(),
    ],
    methods,
    events: rows,
  };
}
