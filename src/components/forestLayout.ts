import type { Need, Tree, Variant } from "@/contracts";

/** full = big card, small = price square, chip = "N dead" count, dot / dotchip = the same for a folded branch. */
export type ItemKind = "full" | "small" | "chip" | "dot" | "dotchip";
export type Item = {
  id: string;
  kind: ItemKind;
  tree_id: string;
  parentVariant: string | null;
  generation: number;
  status: Variant["status"];
  members: Variant[]; // one variant, or every variant folded into a chip
  x: number; // left
  y: number; // top
  w: number;
  h: number;
};
export type Branch = { tree: Tree; need: Need | undefined; expanded: boolean; x: number; y: number; w: number; h: number };
export type ForestEdge = { id: string; tree_id: string; x1: number; y1: number; x2: number; y2: number; status: Variant["status"] | "branch" };
export type Forest = {
  root: { x: number; y: number; w: number; h: number };
  branches: Branch[];
  items: Item[];
  edges: ForestEdge[];
  width: number;
  height: number;
  generations: number;
  rowY: (g: number) => number;
};

export const SIZE: Record<ItemKind, { w: number; h: number; gap: number }> = {
  full: { w: 122, h: 112, gap: 10 },
  small: { w: 56, h: 56, gap: 8 },
  chip: { w: 54, h: 44, gap: 8 },
  dot: { w: 16, h: 16, gap: 4 },
  dotchip: { w: 30, h: 18, gap: 4 },
};
export const ROOT = { w: 220, h: 46 };
export const LABEL = { expanded: { w: 260, h: 70 }, folded: { w: 140, h: 70 } };
const LABEL_Y = 84;
const GEN0_Y = 196;
const ROW_H = 136;
const BRANCH_GAP = 36;

const RANK: Record<Variant["status"], number> = { winner: 0, live: 1, dead: 2, sim: 3 };
const order = (a: Item, b: Item) => {
  const va = a.members[0], vb = b.members[0];
  return RANK[a.status] - RANK[b.status] || (vb.sim?.p_buy ?? 0) - (va.sim?.p_buy ?? 0) || a.id.localeCompare(b.id);
};

/**
 * Turns one tree's variants into display items. In the selected branch, childless variants that are not news (never
 * launched, or from an older generation, and not winners) fold: into small squares when there is room, into
 * "×N dead"-style chips when crowded. Other branches show their lineage as dots and fold every leaf into counts.
 */
export function buildItems(tree_id: string, variants: Variant[], expanded: boolean, crowded: boolean): Item[] {
  const ids = new Set(variants.map((v) => v.id));
  const hasKids = new Set(variants.filter((v) => v.parent_id && ids.has(v.parent_id)).map((v) => v.parent_id!));
  const lastGen = variants.reduce((m, v) => Math.max(m, v.generation), 0);
  const parentOf = (v: Variant) => (v.parent_id && ids.has(v.parent_id) ? v.parent_id : null);
  const items: Item[] = [];
  const groups = new Map<string, Variant[]>();
  const one = (v: Variant, kind: ItemKind): Item => ({
    id: v.id, kind, tree_id, parentVariant: parentOf(v), generation: v.generation, status: v.status, members: [v], x: 0, y: 0, ...SIZE[kind],
  });
  for (const v of variants) {
    // A folded branch keeps only its lineage (parents) as dots; the selected one also keeps winners and new launches.
    const foldable = !hasKids.has(v.id) && (!expanded || (v.status !== "winner" && (v.status === "sim" || v.generation < lastGen)));
    if (!foldable) items.push(one(v, expanded ? "full" : "dot"));
    else if (expanded && !crowded) items.push(one(v, "small"));
    else {
      const key = `${parentOf(v) ?? "root"}|${v.generation}|${v.status}`;
      groups.set(key, [...(groups.get(key) ?? []), v]);
    }
  }
  for (const [key, vs] of groups) {
    if (vs.length === 1) items.push(one(vs[0], expanded ? "small" : "dot"));
    else {
      const kind: ItemKind = expanded ? "chip" : "dotchip";
      items.push({ id: `fold:${tree_id}:${key}`, kind, tree_id, parentVariant: parentOf(vs[0]), generation: vs[0].generation, status: vs[0].status, members: vs, x: 0, y: 0, ...SIZE[kind] });
    }
  }
  return items;
}

/** Lays out one branch's items in local coordinates (tidy tree: leaves left to right, parents centred over children). */
function layoutBranch(items: Item[], rowY: (g: number) => number): number {
  const kids = new Map<string, Item[]>();
  const roots: Item[] = [];
  for (const it of items) {
    if (it.parentVariant) kids.set(it.parentVariant, [...(kids.get(it.parentVariant) ?? []), it]);
    else roots.push(it);
  }
  const childrenOf = (it: Item) => (it.members.length === 1 ? kids.get(it.members[0].id) ?? [] : []);
  roots.sort(order);
  const trunk = roots.filter((r) => childrenOf(r).length);
  const rest = roots.filter((r) => !childrenOf(r).length);
  const half = Math.ceil(rest.length / 2);
  const ordered = [...rest.slice(0, half), ...trunk, ...rest.slice(half)];

  let cursor = 0;
  const log: Item[] = []; // placement order, so a subtree can be shifted as a whole
  const place = (list: Item[], canStack: boolean): number[] => {
    const xs: number[] = [];
    let run: Item[] = [];
    // Small roots stack two high to save width; roots have no incoming variant edge, so nothing passes through them.
    const flush = () => {
      run.forEach((it, i) => {
        const slot = it.w + SIZE[it.kind].gap;
        const cx = cursor + slot / 2 + Math.floor(i / 2) * slot;
        it.x = cx - it.w / 2;
        it.y = rowY(it.generation) + (i % 2) * (it.h + 8);
        log.push(it);
        xs.push(cx);
      });
      if (run.length) cursor += Math.ceil(run.length / 2) * (run[0].w + SIZE[run[0].kind].gap);
      run = [];
    };
    for (const it of list) {
      const children = childrenOf(it).sort(order);
      if (canStack && it.kind === "small" && !children.length) {
        run.push(it);
        continue;
      }
      flush();
      let cx: number;
      if (!children.length) {
        const slot = it.w + SIZE[it.kind].gap;
        cx = cursor + slot / 2;
        cursor += slot;
      } else {
        // A wide parent over narrow children: widen the subtree to the parent's slot and centre the children in it.
        const start = cursor, mark = log.length;
        const c = place(children, false);
        const slot = it.w + SIZE[it.kind].gap;
        const dx = Math.max(0, (slot - (cursor - start)) / 2);
        if (dx) {
          for (const d of log.slice(mark)) d.x += dx;
          cursor = start + slot;
        }
        cx = (Math.min(...c) + Math.max(...c)) / 2 + dx;
      }
      it.x = cx - it.w / 2;
      it.y = rowY(it.generation);
      log.push(it);
      xs.push(cx);
    }
    flush();
    return xs;
  };
  place(ordered, true);
  return cursor;
}

export function layoutForest(input: {
  trees: Tree[];
  needs: Need[];
  variants: Variant[];
  selectedId: string | undefined;
}): Forest {
  const rowY = (g: number) => GEN0_Y + g * ROW_H;
  // Oldest branch on the left, newest on the right, so a new idea grows at the edge.
  const trees = [...input.trees].sort((a, b) => a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id));
  const crowded = trees.length >= 3;
  const byTree = new Map<string, Variant[]>();
  for (const v of input.variants) byTree.set(v.tree_id, [...(byTree.get(v.tree_id) ?? []), v]);

  const items: Item[] = [];
  const edges: ForestEdge[] = [];
  const branches: Branch[] = [];
  let cursor = 0;
  let maxGen = 0;
  for (const tree of trees) {
    const expanded = tree.id === input.selectedId;
    const vs = byTree.get(tree.id) ?? [];
    const its = buildItems(tree.id, vs, expanded, crowded);
    const span = layoutBranch(its, rowY);
    const lbl = expanded ? LABEL.expanded : LABEL.folded;
    const w = Math.max(span, lbl.w);
    const shift = cursor + (w - span) / 2;
    for (const it of its) {
      it.x += shift;
      maxGen = Math.max(maxGen, it.generation);
    }
    const branch: Branch = { tree, need: input.needs.find((n) => n.tree_id === tree.id), expanded, x: cursor + w / 2 - lbl.w / 2, y: LABEL_Y, ...lbl };
    branches.push(branch);
    const byVariant = new Map<string, Item>();
    for (const it of its) if (it.members.length === 1) byVariant.set(it.members[0].id, it);
    for (const it of its) {
      const p = it.parentVariant ? byVariant.get(it.parentVariant) : undefined;
      const [x1, y1] = p ? [p.x + p.w / 2, p.y + p.h] : [branch.x + branch.w / 2, branch.y + branch.h];
      edges.push({ id: `e:${it.id}`, tree_id: tree.id, x1, y1, x2: it.x + it.w / 2, y2: it.y, status: it.status });
    }
    items.push(...its);
    cursor += w + BRANCH_GAP;
  }
  const width = Math.max(ROOT.w, cursor - BRANCH_GAP);
  const centres = branches.map((b) => b.x + b.w / 2);
  const rootCx = centres.length ? (centres[0] + centres[centres.length - 1]) / 2 : width / 2;
  const root = { x: rootCx - ROOT.w / 2, y: 0, ...ROOT };
  for (const b of branches)
    edges.push({ id: `e:root:${b.tree.id}`, tree_id: b.tree.id, x1: rootCx, y1: root.h, x2: b.x + b.w / 2, y2: b.y, status: "branch" });
  const bottom = items.reduce((m, it) => Math.max(m, it.y + it.h), LABEL_Y + LABEL.expanded.h);
  return { root, branches, items, edges, width, height: bottom, generations: items.length ? maxGen + 1 : 0, rowY };
}
