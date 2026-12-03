// Offline, deterministic dependencies for the backtest (DATA_SOURCE=mock). No network, no LLM. The numbers are fake:
// they exist so the API route, the dashboard and `npm run smoke` work offline. Regenerate fixture.json with
// `npx tsx scripts/backtest.mts --mock`.
import type { BuyerType, Need, Twin } from "@/contracts";
import { N_TWINS, hash, rng, samplePrior } from "@/world";
import { EVENTS, asOf, type BacktestEvent } from "./events";
import { runBacktest, type BacktestDeps, type BacktestResult, type RawEvidence } from "./pipeline";

const DAY = 86_400_000;
const iso = (t: number) => new Date(t).toISOString().replace(".000Z", "Z");

function twinsFor(need: Need): Twin[] {
  const r = rng(hash(`twins:${need.id}`));
  return Array.from({ length: N_TWINS }, (_, i) => ({
    id: `${need.id}-twin-${i}`,
    tree_id: need.tree_id,
    weight: 1 / N_TWINS,
    alive: true,
    params: samplePrior(r, (i + 1) % 10 === 0 ? 2 : 1),
    born_generation: 0,
    died_generation: null,
  }));
}

function buyersFor(need: Need): BuyerType[] {
  const r = rng(hash(`mock-buyers:${need.text}:${need.evidence ?? ""}`));
  const base = 600 + 2400 * r();
  return [
    { label: "budget buyer", kind: "human" as const, share: 0.5, wtp: base * 0.6, cares: ["price"] },
    { label: "busy professional", kind: "human" as const, share: 0.3, wtp: base * 1.6, cares: ["time", "quality"] },
    { label: "procurement agent", kind: "agent" as const, share: 0.2, wtp: base, cares: ["spec", "price"] },
  ].map((b, i) => ({
    id: `${need.id}-bt-${i + 1}`,
    need_id: need.id,
    label: b.label,
    kind: b.kind,
    share: b.share,
    wtp_median_cents: Math.round(b.wtp),
    wtp_spread: 0.6,
    cares_about: b.cares,
    evidence_urls: [],
  }));
}

function mockEvidence(e: BacktestEvent, as_of: string | null): RawEvidence {
  const t = Date.parse(asOf(e));
  const r = rng(hash(`mock-ev:${e.id}:${as_of ?? "now"}`));
  const n = 3 + Math.floor(r() * 5);
  const hits = Array.from({ length: n }, (_, i) => {
    // Time Machine pages are all before as_of; "today's search" also returns two pages from after launch.
    const after = as_of === null && i < 2;
    const at = after ? t + (5 + 30 * r()) * DAY : t - (1 + 60 * r()) * DAY;
    return { url: `https://example.com/mock/${e.id}/${i}`, title: `Mock page ${i + 1} for ${e.category}`, query: [e.demand_query, e.competitor_query, e.name_query][i % 3], acquired_at: iso(at), published_at: iso(at - DAY) };
  });
  return { source: "mock", hits, own_page: null };
}

export const mockDeps: BacktestDeps = {
  mode: "mock",
  evidence: async (e, as_of) => mockEvidence(e, as_of),
  build: async (need) => ({ buyer_types: buyersFor(need), twins: twinsFor(need) }),
  naive: async (e) => {
    const r = rng(hash(`mock-naive:${e.id}`));
    const a = r(), b = r(), c = r(), s = a + b + c;
    const p = [a / s, b / s, c / s];
    const label = (["strong", "middling", "weak"] as const)[p.indexOf(Math.max(...p))];
    return { label, p_strong: p[0], p_middling: p[1], p_weak: p[2] };
  },
  recognise: async () => ({ known: false, note: "mock" }),
};

export const MOCK_GENERATED_AT = "2026-12-03T12:00:00Z";

/** The mock backtest, computed from scratch (deterministic). */
export async function computeMockBacktest(): Promise<BacktestResult> {
  const r = await runBacktest(EVENTS, mockDeps, { concurrency: 1, generated_at: MOCK_GENERATED_AT });
  return {
    ...r,
    cost: { tm_search: 0, tm_fetch_pages: 0, live_search: 0, keenable_usd: 0, llm_calls: 0, llm_in_tokens: 0, llm_out_tokens: 0, cache_hits: 0 },
    wall_s: 0,
  };
}
