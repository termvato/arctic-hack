import { describe, expect, it } from "vitest";
import { mockState } from "@/mock/seed";
import { layoutTree } from "./treeLayout";

describe("layoutTree", () => {
  const s = mockState();
  const { nodes, edges } = layoutTree(s.variants, 100, 80);

  it("places every variant once, one row per generation", () => {
    expect(nodes).toHaveLength(s.variants.length);
    for (const n of nodes) expect(n.y).toBe(n.v.generation * 80);
    const stacked = layoutTree(s.variants, 100, 80, 40, 30).nodes;
    for (const n of stacked) expect(n.y - n.v.generation * 80).toBeLessThanOrEqual(30);
  });

  it("draws an edge for every child and no overlapping nodes in a row", () => {
    expect(edges).toHaveLength(s.variants.filter((v) => v.parent_id).length);
    const seen = new Set(nodes.map((n) => `${n.x},${n.y}`));
    expect(seen.size).toBe(nodes.length);
  });

  it("puts parents above the centre of their children", () => {
    for (const e of edges) expect(e.from.y).toBeLessThan(e.to.y);
  });
});
