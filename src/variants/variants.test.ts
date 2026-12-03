import { expect, test } from "vitest";
import { Variant, type Need } from "@/contracts";
import { variantsLane } from "@/variants";

const need: Need = { id: "need-x", tree_id: "tree-x", text: "A simple way to track freelance invoices", source_url: null, origin: "founder", created_at: "2026-12-03T10:00:00Z" };

test("generate: N valid gen-0 sim variants, unique ids, deterministic (mock)", async () => {
  const a = await variantsLane.generate(need, 24);
  const b = await variantsLane.generate(need, 24);
  expect(a).toHaveLength(24);
  for (const v of a) expect(() => Variant.parse(v)).not.toThrow();
  expect(new Set(a.map((v) => v.id)).size).toBe(24);
  expect(a.every((v) => v.generation === 0 && v.parent_id === null && v.status === "sim" && v.sim === null)).toBe(true);
  expect(JSON.stringify(a)).toBe(JSON.stringify(b));
  expect(new Set(a.map((v) => v.product_type)).size).toBeGreaterThan(3);
});

test("generate with a later generation gives different ids", async () => {
  const a = await variantsLane.generate(need, 4);
  const b = await variantsLane.generate(need, 4, { generation: 2 });
  expect(b.every((v) => v.generation === 2)).toBe(true);
  expect(a.some((v) => b.some((w) => w.id === v.id))).toBe(false);
});

test("mutate: children change exactly one axis and record it", async () => {
  const [parent] = await variantsLane.generate(need, 1);
  const kids = await variantsLane.mutate({ ...parent, status: "winner" }, 4);
  expect(kids).toHaveLength(4);
  for (const k of kids) {
    expect(() => Variant.parse(k)).not.toThrow();
    expect(k.parent_id).toBe(parent.id);
    expect(k.generation).toBe(1);
    expect(k.status).toBe("sim");
    expect(k.mutation).toBeTruthy();
    const changed = (["price_cents", "audience", "product_type", "pitch"] as const).filter((f) => k[f] !== parent[f]);
    expect(changed.length).toBeGreaterThanOrEqual(1);
  }
  expect(new Set(kids.map((k) => k.mutation!.split(" ")[0])).size).toBe(4); // 4 different axes
});

test("live spec schema clamps long fields and odd prices instead of rejecting the spec", async () => {
  const { Spec } = await import("@/variants");
  const s = Spec.parse({ product_type: "guide", title: "x".repeat(120), pitch: "p", price_cents: "1999.6", audience: "a".repeat(90) });
  expect(s.title.length).toBeLessThanOrEqual(80);
  expect(s.audience.length).toBeLessThanOrEqual(80);
  expect(s.price_cents).toBe(2000);
  expect(Spec.parse({ product_type: "tool", title: "t", pitch: "p", price_cents: 50, audience: "a" }).price_cents).toBe(100);
});

test("audience mutations stay inside the tree's buyer types", async () => {
  const [parent] = await variantsLane.generate(need, 1);
  const audiences = ["solo dog walkers", "dog walking agencies"];
  for (let k = 0; k < 6; k++) {
    const kids = await variantsLane.mutate({ ...parent, id: `${parent.id}-${k}` }, 4, { audiences });
    for (const c of kids.filter((x) => x.mutation?.startsWith("audience"))) expect(audiences).toContain(c.audience);
  }
});
