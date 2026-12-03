// Live dependencies: Keenable Time Machine evidence, the world model's LLM build, Haiku baselines. All cached in data/cache/.
import { z } from "zod";
import { mode } from "@/db";
import { completeJson } from "@/llm";
import { worldLane } from "@/world";
import { cached } from "./cache";
import type { BacktestEvent } from "./events";
import { liveSearch, tmFetch, tmSearch, type TmHit } from "./keenable-tm";
import type { BacktestDeps, NaiveGuess, RawEvidence } from "./pipeline";

const PER_QUERY = 5;

async function retry<T>(fn: () => Promise<T>, tries = 3): Promise<T> {
  for (let i = 0; ; i++) {
    try {
      return await fn();
    } catch (err) {
      if (i + 1 >= tries) throw err;
    }
  }
}

function hitsFrom(results: [string, TmHit[]][]): RawEvidence["hits"] {
  const seen = new Set<string>();
  const out: RawEvidence["hits"] = [];
  for (const [query, hits] of results)
    for (const h of hits.slice(0, PER_QUERY)) {
      if (seen.has(h.url)) continue;
      seen.add(h.url);
      out.push({ url: h.url, title: h.title ?? "", query, acquired_at: h.acquired_at ?? null, published_at: h.published_at ?? null, snippet: h.snippet?.slice(0, 300) });
    }
  return out;
}

const Naive = z.object({
  label: z.enum(["strong", "middling", "weak"]),
  p_strong: z.number().min(0).max(1),
  p_middling: z.number().min(0).max(1),
  p_weak: z.number().min(0).max(1),
});

const RULE = `Labels (one rule for every launch):
- strong: at least $1,000 revenue in the first ~30 days, or at least $1,000 MRR within 60 days, or a top-5 Product Hunt day rank plus at least 30 paying customers in week 1.
- weak: no paying customers (or at most about $50 revenue) after at least a week, and at most 10 Product Hunt upvotes.
- middling: everything in between.`;

export function liveDeps(): BacktestDeps {
  if (mode() !== "live") throw new Error("live backtest needs DATA_SOURCE=live");
  return {
    mode: "live",

    async evidence(e: BacktestEvent, as_of: string | null): Promise<RawEvidence> {
      const queries = [e.demand_query, e.competitor_query, e.name_query];
      if (as_of) {
        const [results, own] = await Promise.all([
          Promise.all(queries.map(async (q) => [q, await tmSearch(q, as_of, PER_QUERY)] as [string, TmHit[]])),
          tmFetch([e.url], as_of, 800),
        ]);
        const p = own[0];
        return {
          source: "time-machine",
          hits: hitsFrom(results),
          own_page: p ? { url: e.url, status: p.status, acquired_at: p.acquired_at ?? null, content: p.status === "ok" ? p.content : undefined } : null,
        };
      }
      const results = await Promise.all(queries.map(async (q) => [q, await liveSearch(q, PER_QUERY)] as [string, TmHit[]]));
      return { source: "live-search", hits: hitsFrom(results), own_page: null };
    },

    build: (need) => cached("world-build", need, () => retry(() => worldLane.build(need))),

    naive: (e) =>
      cached("naive", { id: e.id, v: 1 }, () =>
        retry(async (): Promise<NaiveGuess> => {
          const prompt = `A small online product launched on ${e.launch_date}.
Product: ${e.name}. ${e.pitch}. For: ${e.audience}. Type: ${e.product_type}. Launch price: ${(e.price_cents / 100).toFixed(2)} (${e.price_text}).
Will its launch be strong, middling or weak?
${RULE}
Give your best label and a probability for each label (they sum to 1).
JSON shape: {"label":"middling","p_strong":0.2,"p_middling":0.5,"p_weak":0.3}`;
          const g = Naive.parse(await completeJson({ prompt, model: "fast", maxTokens: 2000, tag: "backtest.naive" }));
          const s = g.p_strong + g.p_middling + g.p_weak || 1;
          return { label: g.label, p_strong: g.p_strong / s, p_middling: g.p_middling / s, p_weak: g.p_weak / s };
        }),
      ),

    recognise: (e) =>
      cached("recognise", { id: e.id, v: 1 }, () =>
        retry(async () => {
          const prompt = `Do you have any knowledge of a product called "${e.name}" (${e.url}): ${e.pitch}? It launched around ${e.launch_date}.
Say known=true only if you recall this specific product from your training data, and what you recall about how it did.
JSON shape: {"known":false,"note":"..."}`;
          return z.object({ known: z.boolean(), note: z.string() }).parse(await completeJson({ prompt, model: "fast", maxTokens: 2000, tag: "backtest.recognise" }));
        }),
      ),
  };
}
