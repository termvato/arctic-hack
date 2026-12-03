import type { Variant } from "@/contracts";

export type Placed = { v: Variant; x: number; y: number; compact: boolean };
export type Edge = { from: Placed; to: Placed };

const RANK: Record<Variant["status"], number> = { winner: 0, live: 1, dead: 2, sim: 3 };

function order(a: Variant, b: Variant) {
  return RANK[a.status] - RANK[b.status] || (b.sim?.p_buy ?? 0) - (a.sim?.p_buy ?? 0) || a.id.localeCompare(b.id);
}

/** Tidy layered layout: leaves get consecutive slots, parents sit centred over their children. x is the node centre. */
export function layoutTree(
  variants: Variant[],
  colW: number,
  rowH: number,
  compactW = colW,
  compactH = 0, // > 0 stacks runs of compact roots two high to save width (roots have no incoming edge)
): { nodes: Placed[]; edges: Edge[]; width: number; height: number } {
  const ids = new Set(variants.map((v) => v.id));
  const kids = new Map<string, Variant[]>();
  const roots: Variant[] = [];
  for (const v of variants) {
    if (v.parent_id && ids.has(v.parent_id)) {
      const list = kids.get(v.parent_id) ?? [];
      list.push(v);
      kids.set(v.parent_id, list);
    } else roots.push(v);
  }
  // Roots with descendants go to the middle so the branches read as a trunk.
  roots.sort(order);
  const withKids = roots.filter((r) => kids.has(r.id));
  const without = roots.filter((r) => !kids.has(r.id));
  const half = Math.ceil(without.length / 2);
  const ordered = [...without.slice(0, half), ...withKids, ...without.slice(half)];

  // Leaves that are not news (never launched, or from an older generation) get a small slot.
  const lastGen = variants.reduce((m, v) => Math.max(m, v.generation), 0);
  const placed = new Map<string, Placed>();
  let cursor = 0;
  const isCompact = (v: Variant) => !kids.has(v.id) && (v.status === "sim" || v.generation < lastGen);
  const stack = compactH > 0 ? 2 : 1;
  /** Places a sibling list left to right; returns the centre x of each sibling. */
  const placeGroup = (list: Variant[], canStack: boolean): number[] => {
    const xs: number[] = [];
    let run: Variant[] = [];
    const rows = canStack ? stack : 1;
    const flush = () => {
      run.forEach((v, i) => {
        const x = cursor + compactW / 2 + Math.floor(i / rows) * compactW;
        placed.set(v.id, { v, x, y: v.generation * rowH + (i % rows) * compactH, compact: true });
        xs.push(x);
      });
      cursor += Math.ceil(run.length / rows) * compactW;
      run = [];
    };
    for (const v of list) {
      if (isCompact(v)) {
        run.push(v);
        continue;
      }
      flush();
      const children = (kids.get(v.id) ?? []).sort(order);
      let x: number;
      if (!children.length) {
        x = cursor + colW / 2;
        cursor += colW;
      } else {
        const cx = placeGroup(children, false);
        x = (Math.min(...cx) + Math.max(...cx)) / 2;
      }
      placed.set(v.id, { v, x, y: v.generation * rowH, compact: false });
      xs.push(x);
    }
    flush();
    return xs;
  };
  placeGroup(ordered, true);

  const nodes = [...placed.values()];
  const edges: Edge[] = [];
  for (const n of nodes) {
    const p = n.v.parent_id ? placed.get(n.v.parent_id) : undefined;
    if (p) edges.push({ from: p, to: n });
  }
  return { nodes, edges, width: Math.max(colW, cursor), height: (lastGen + 1) * rowH };
}
