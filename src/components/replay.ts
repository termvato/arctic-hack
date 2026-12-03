// Replay of an idea's recorded history for the guided demo: cut the selected idea's state at a virtual time.
import type { AppState } from "@/contracts";
import type { AgentDecision } from "@/buyers/agent";

/** null: the selected idea, or the idea with the most judged generations if it has fewer than 2. */
export const TOUR_REPLAY_TREE: string | null = null;
/** Share of each generation's slot spent moving its clock; the rest holds on its results. */
const MOVE = 0.8;

export type Span = { gen: number; start: number; end: number };
/** The tour's replay: which idea, the virtual time, and that idea's agent decisions. */
export type Replay = { tree: string; t: number; decisions: AgentDecision[] };

const ms = (iso: string) => Date.parse(iso);
const judged = (s: AppState, treeId: string) =>
  new Set(s.reports.filter((r) => r.tree_id === treeId && r.error != null).map((r) => r.generation)).size;

export function pickReplayTree(s: AppState, selected: string | undefined, fixed = TOUR_REPLAY_TREE): string | undefined {
  if (fixed && s.trees.some((t) => t.id === fixed)) return fixed;
  if (selected && judged(s, selected) >= 2) return selected;
  const best = [...s.trees].sort((a, b) => judged(s, b.id) - judged(s, a.id))[0];
  return best && judged(s, best.id) > judged(s, selected ?? "") ? best.id : selected;
}

/**
 * Time span of each generation 0..tree.generation. A generation starts at its versions' first sale or decision (gen 0
 * at planting) and runs until the next one starts; versions carried over keep selling inside the newer span.
 */
export function replaySpans(s: AppState, treeId: string, decisions: AgentDecision[] = []): Span[] {
  const tree = s.trees.find((t) => t.id === treeId);
  if (!tree) return [];
  const genOf = new Map(s.variants.filter((v) => v.tree_id === treeId).map((v) => [v.id, v.generation]));
  const first = new Map<number, number>();
  let last = ms(tree.created_at);
  const note = (variant: string, at: string) => {
    const g = genOf.get(variant);
    if (g == null || Number.isNaN(ms(at))) return;
    first.set(g, Math.min(first.get(g) ?? Infinity, ms(at)));
    last = Math.max(last, ms(at));
  };
  for (const x of s.sales) note(x.variant_id, x.at);
  for (const d of decisions) note(d.variant_id, d.at);
  // A generation with no activity of its own sits evenly between its neighbours (after the last event if none follow).
  const starts = [ms(tree.created_at)];
  for (let g = 1; g <= tree.generation; g++) {
    let next = g, at = first.get(g);
    while (at == null && next < tree.generation) at = first.get(++next);
    const prev = starts[g - 1];
    starts.push(Math.max(prev + 1, at == null ? last + 1 : prev + (at - prev) / (next - g + 1)));
  }
  return starts.map((start, g) => ({ gen: g, start, end: g < tree.generation ? starts[g + 1] - 1 : Math.max(start, last) }));
}

const genAt = (spans: Span[], t: number) => spans.filter((x) => x.start <= t).at(-1)?.gen ?? 0;

/**
 * The state as it was at time t for one idea; other ideas are untouched. Versions, reports and twins are cut by
 * generation; sales by timestamp; exposures (no timestamp) grow evenly across their generation's span.
 */
export function stateAsOf(s: AppState, treeId: string, t: number, decisions: AgentDecision[] = []): AppState {
  const spans = replaySpans(s, treeId, decisions);
  if (!spans.length) return s;
  const g = genAt(spans, t);
  const span = spans[g];
  if (g === spans.length - 1 && t >= span.end) return s;
  const mine = new Set(s.variants.filter((v) => v.tree_id === treeId).map((v) => v.id));
  const genOf = new Map(s.variants.filter((v) => mine.has(v.id)).map((v) => [v.id, v.generation]));
  const reports = s.reports.filter((r) => r.tree_id !== treeId || r.generation < g);
  const killed = new Set(reports.filter((r) => r.tree_id === treeId).flatMap((r) => r.killed));
  const frac = span.end > span.start ? Math.min(1, Math.max(0, (t - span.start) / (span.end - span.start))) : 1;
  const sales = s.sales.filter((x) => !mine.has(x.variant_id) || (genOf.get(x.variant_id)! <= g && ms(x.at) <= t));
  const sold = (list: AppState["sales"], id: string) => list.reduce((a, x) => a + (x.variant_id === id ? 1 : 0), 0);
  return {
    ...s,
    trees: s.trees.map((x) => (x.id === treeId ? { ...x, generation: g } : x)),
    variants: s.variants
      .filter((v) => !mine.has(v.id) || v.generation <= g)
      .map((v) => (mine.has(v.id) && (v.status === "dead" || v.status === "winner") && !killed.has(v.id) && g < spans.length - 1 ? { ...v, status: "live" as const } : v)),
    sales,
    exposures: s.exposures.flatMap((e) => {
      if (!mine.has(e.variant_id)) return [e];
      const vg = genOf.get(e.variant_id)!;
      if (vg > g) return [];
      if (vg < g) return [e];
      // Visits grow with the span, and never fall behind the orders already shown.
      const total = sold(s.sales, e.variant_id);
      return [{ ...e, views: Math.round(e.views * Math.max(frac, total ? sold(sales, e.variant_id) / total : 0)) }];
    }),
    reports,
    twins: s.twins
      .filter((x) => x.tree_id !== treeId || x.born_generation === 0 || x.born_generation < g)
      .map((x) => (x.tree_id === treeId && x.died_generation != null && x.died_generation >= g ? { ...x, alive: true, died_generation: null, weight: x.weight || 1 } : x)),
  };
}

/** Agent decisions visible at time t, given the state already cut by stateAsOf. */
export function decisionsAsOf(decisions: AgentDecision[], cut: AppState, t: number): AgentDecision[] {
  const ids = new Set(cut.variants.map((v) => v.id));
  return decisions.filter((d) => ids.has(d.variant_id) && ms(d.at) <= t);
}

/**
 * Virtual clock: tour progress u in [0, 1] to a time in the recorded run. Each generation gets an equal slot, however
 * long it really took: its clock moves for MOVE of the slot, then holds on its results. u = 1 is the finished run.
 */
export function replayClock(spans: Span[], u: number): number {
  if (!spans.length) return 0;
  const slot = Math.min(Math.max(u, 0), 1) * spans.length;
  const k = Math.min(Math.floor(slot), spans.length - 1);
  const f = Math.min(1, (slot - k) / MOVE);
  return spans[k].start + f * (spans[k].end - spans[k].start);
}

/** How much faster than real time the replay runs over `seconds`; shown on the tour card. */
export function replaySpeed(spans: Span[], seconds: number): string {
  if (!spans.length) return "1x";
  const n = (spans.at(-1)!.end - spans[0].start) / 1000 / seconds;
  return `${n >= 10 ? Math.round(n).toLocaleString("en-US") : n.toFixed(1)}x`;
}
