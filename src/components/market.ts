// Pure helpers for the buyer and sim panels (no React, no fetch), so they can be unit tested.
import type { AgentDecision } from "@/buyers/agent";
import type { SimResult } from "@/sim-buyers";

/** One dot on the forest: a buyer visiting a variant. agent = Claude agent buyer (grey), sim = simulated persona (white). */
export type Visit = { id: string; kind: "agent" | "sim"; variant_id: string; buy: boolean; reason: string; who: string; delayMs: number };

export type SimRun = Pick<SimResult, "per_variant" | "per_persona" | "backend" | "ms"> & { tree_id: string; generation: number; at: string };

const STAGGER_MS = 90;

/** The newest round of agent decisions (one POST /api/buyers writes one `at`). */
export function latestAgentVisits(decisions: AgentDecision[], max = 60): Visit[] {
  const at = decisions.reduce((m, d) => (d.at > m ? d.at : m), "");
  return decisions
    .filter((d) => d.at === at)
    .slice(0, max)
    .map((d, i) => ({ id: `agent:${d.at}:${i}`, kind: "agent", variant_id: d.variant_id, buy: d.buy, reason: d.reason, who: d.persona, delayMs: i * STAGGER_MS }));
}

/** The last sim round's choices (walk-aways have no target), buys first so they are never cut. */
export function simVisits(run: SimRun | undefined, max = 36): Visit[] {
  if (!run) return [];
  const last = run.per_persona.reduce((m, r) => Math.max(m, r.round), 0);
  const rows = run.per_persona.filter((r) => r.round === last && r.variant_id !== "none");
  const picked = [...rows.filter((r) => r.buy), ...rows.filter((r) => !r.buy)].slice(0, max);
  return picked.map((r, i) => ({ id: `sim:${run.at}:${r.persona_id}:${r.round}`, kind: "sim", variant_id: r.variant_id, buy: r.buy, reason: r.reason, who: r.persona_id, delayMs: i * STAGGER_MS }));
}

export type Rates = { variant_id: string; sim: number | null; simViews: number; real: number | null; realViews: number; sales: number };

/** Simulated buy rate (sim buys / sim views, modelled) next to the real one (sales / views, measured). */
export function buyRates(variantIds: string[], run: SimRun | undefined, salesBy: Map<string, number>, viewsBy: Map<string, number>): Rates[] {
  const sim = new Map(run?.per_variant.map((p) => [p.variant_id, p]) ?? []);
  return variantIds.map((id) => {
    const s = sim.get(id);
    const views = viewsBy.get(id) ?? 0;
    const sales = salesBy.get(id) ?? 0;
    return { variant_id: id, sim: s && s.views ? s.buys / s.views : null, simViews: s?.views ?? 0, real: views ? Math.min(1, sales / views) : null, realViews: views, sales };
  });
}
