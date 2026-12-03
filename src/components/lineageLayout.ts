// Layout for the family tree of one idea (pure, so it is unit tested). One row per generation; only variants that went
// on sale are drawn. Children sit under their parent, so lines from a winner to its children stay short and uncrossed.
import type { Variant } from "@/contracts";

export type LNode = { v: Variant; gen: number; col: number; kind: "winner" | "live" | "benched" | "dead"; bred: number };
export type LEdge = { from: string; to: string; winner: boolean; dead: boolean };
export type Lineage = { rows: { gen: number; nodes: LNode[]; untested: number }[]; edges: LEdge[]; cols: number };

const rank = { winner: 0, live: 1, benched: 2, dead: 3 } as const;
export const kindOf = (v: Variant): LNode["kind"] => (v.status === "sim" ? "benched" : v.status);
const launched = (v: Variant) => v.status !== "sim" || !!v.creem_product_id;

export function lineage(variants: Variant[]): Lineage {
  const bred = new Map<string, number>();
  for (const v of variants) if (v.parent_id) bred.set(v.parent_id, (bred.get(v.parent_id) ?? 0) + 1);
  const gens = [...new Set(variants.map((v) => v.generation))].sort((a, b) => a - b);
  const colOf = new Map<string, number>();
  const rows: Lineage["rows"] = [];
  for (const g of gens) {
    const all = variants.filter((v) => v.generation === g);
    const shown = all.filter(launched);
    // Under the parent first (by the parent's column), then the fresh ones; within that, winners first.
    const key = (v: Variant) => (v.parent_id && colOf.has(v.parent_id) ? colOf.get(v.parent_id)! : 1e6);
    shown.sort((a, b) => key(a) - key(b) || rank[kindOf(a)] - rank[kindOf(b)] || b.price_cents - a.price_cents || a.id.localeCompare(b.id));
    const nodes = shown.map((v, i) => ({ v, gen: g, col: i, kind: kindOf(v), bred: bred.get(v.id) ?? 0 }));
    rows.push({ gen: g, nodes, untested: all.length - shown.length });
    for (const n of nodes) colOf.set(n.v.id, n.col);
  }
  const cols = Math.max(1, ...rows.map((r) => r.nodes.length));
  // Centre every row under the widest one.
  for (const r of rows) {
    const off = (cols - r.nodes.length) / 2;
    for (const n of r.nodes) n.col += off;
  }
  const byId = new Map(rows.flatMap((r) => r.nodes).map((n) => [n.v.id, n]));
  const edges: LEdge[] = [];
  for (const n of byId.values()) {
    const p = n.v.parent_id ? byId.get(n.v.parent_id) : undefined;
    if (p) edges.push({ from: p.v.id, to: n.v.id, winner: p.kind === "winner", dead: n.kind === "dead" });
  }
  return { rows, edges, cols };
}
