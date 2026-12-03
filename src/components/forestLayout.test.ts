import { describe, expect, it } from "vitest";
import { AppState } from "@/contracts";
import { mockState } from "@/mock/seed";
import { layoutForest, type Item } from "./forestLayout";
import { forestState } from "./__fixtures__/forest";

const overlap = (a: Item, b: Item) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

describe("layoutForest", () => {
  for (const n of [1, 3, 6]) {
    const s = n === 1 ? mockState() : forestState(n);
    const selectedId = s.trees.at(-1)!.id;
    const f = layoutForest({ trees: s.trees, needs: s.needs, variants: s.variants, selectedId });

    it(`${n} trees: fixture is a valid AppState`, () => {
      expect(() => AppState.parse(s)).not.toThrow();
    });

    it(`${n} trees: every variant shown exactly once, one branch per tree`, () => {
      const shown = f.items.flatMap((i) => i.members.map((m) => m.id)).sort();
      expect(shown).toEqual(s.variants.map((v) => v.id).sort());
      expect(f.branches.map((b) => b.tree.id).sort()).toEqual(s.trees.map((t) => t.id).sort());
    });

    it(`${n} trees: no two items overlap and branches do not overlap`, () => {
      for (let i = 0; i < f.items.length; i++) for (let j = i + 1; j < f.items.length; j++) expect(overlap(f.items[i], f.items[j])).toBe(false);
      const bs = [...f.branches].sort((a, b) => a.x - b.x);
      for (let i = 1; i < bs.length; i++) expect(bs[i].x).toBeGreaterThanOrEqual(bs[i - 1].x + bs[i - 1].w);
    });

    it(`${n} trees: only the selected branch has full cards; edges always point down`, () => {
      for (const it of f.items) if (it.kind === "full") expect(it.tree_id).toBe(selectedId);
      for (const e of f.edges) expect(e.y2).toBeGreaterThan(e.y1);
      expect(f.edges).toHaveLength(f.items.length + f.branches.length);
    });
  }

  it("folds old dead and never-launched variants into counts when crowded", () => {
    const s = forestState(4);
    const f = layoutForest({ trees: s.trees, needs: s.needs, variants: s.variants, selectedId: "tree-1" });
    const chips = f.items.filter((i) => i.tree_id === "tree-1" && i.kind === "chip");
    expect(chips.length).toBeGreaterThan(0);
    for (const c of chips) expect(c.members.length).toBeGreaterThan(1);
  });
});
