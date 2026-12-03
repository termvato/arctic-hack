import { expect, test } from "vitest";
import type { Variant } from "@/contracts";
import { lineage } from "./lineageLayout";

const v = (id: string, generation: number, status: Variant["status"], parent_id: string | null = null, launched = status !== "sim") =>
  ({ id, tree_id: "t", need_id: "n", parent_id, generation, product_type: "guide", title: id, pitch: "", price_cents: 500, audience: "a", content_md: "", mutation: null, sim: null, status, creem_product_id: launched ? `p_${id}` : null, checkout_url: null }) as Variant;

test("only launched variants are drawn; untested ones are counted per generation", () => {
  const L = lineage([v("a", 0, "winner"), v("b", 0, "dead"), v("c", 0, "sim"), v("d", 0, "sim")]);
  expect(L.rows[0].nodes.map((n) => n.v.id)).toEqual(["a", "b"]);
  expect(L.rows[0].untested).toBe(2);
});

test("children sit under their parent and get an edge; a benched variant keeps its node", () => {
  const L = lineage([v("w1", 0, "winner"), v("w2", 0, "winner"), v("x", 0, "dead"), v("c2", 1, "live", "w2"), v("c1", 1, "live", "w1"), v("f", 1, "live"), v("b", 1, "sim", null, true)]);
  const row1 = L.rows[1].nodes.map((n) => n.v.id);
  expect(row1.indexOf("c1")).toBeLessThan(row1.indexOf("c2")); // under w1 before under w2
  expect(row1.slice(0, 2)).toEqual(["c1", "c2"]); // children first, fresh variants after
  expect(L.rows[1].nodes.find((n) => n.v.id === "b")!.kind).toBe("benched");
  expect(L.edges).toEqual(expect.arrayContaining([{ from: "w1", to: "c1", winner: true, dead: false }, { from: "w2", to: "c2", winner: true, dead: false }]));
  expect(L.rows[0].nodes.find((n) => n.v.id === "w1")!.bred).toBe(1);
});
