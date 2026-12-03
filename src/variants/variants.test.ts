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
  expect(new Set(a.map((v) => v.product_type)).size).toBe(3); // three formats
  expect(a.every((v) => v.levels && v.levels.audience.label === v.audience && v.levels.price.id === `price:${v.price_cents}`)).toBe(true);
});

test("generate with a later generation gives different ids", async () => {
  const a = await variantsLane.generate(need, 4);
  const b = await variantsLane.generate(need, 4, { generation: 2 });
  expect(b.every((v) => v.generation === 2)).toBe(true);
  expect(a.some((v) => b.some((w) => w.id === v.id))).toBe(false);
});

test("mutate: children change one or two axes and record them", async () => {
  const [parent] = await variantsLane.generate(need, 1);
  const kids = await variantsLane.mutate({ ...parent, status: "winner" }, 4, { focus: "pitch" });
  expect(kids).toHaveLength(4);
  for (const k of kids) {
    expect(() => Variant.parse(k)).not.toThrow();
    expect(k.parent_id).toBe(parent.id);
    expect(k.generation).toBe(1);
    expect(k.status).toBe("sim");
    expect(k.mutation).toBeTruthy();
    expect(k.changed_axes!.length).toBeGreaterThanOrEqual(1);
    expect(k.changed_axes!.length).toBeLessThanOrEqual(2);
    for (const a of ["audience", "format", "pitch", "price"] as const) expect(k.changed_axes!.includes(a)).toBe(k.levels![a].id !== parent.levels![a].id);
  }
  expect(kids[0].changed_axes).toEqual(["pitch"]); // the focus axis first
  expect(kids[1].changed_axes).toContain("pitch");
  expect(kids[1].changed_axes).toHaveLength(2);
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

// The founder's idea is the product (3 Dec: "iPhone for 200$" used to come back as playbooks and checklists about iPhones).
test("a founder idea with a price is sold as itself, around that price", async () => {
  const { typedPrice, heuristicBrief, priceLevels } = await import("@/variants");
  expect(typedPrice("iphone for 200$")).toBe(20000);
  expect(typedPrice("€12 meal plan")).toBe(1200);
  expect(typedPrice("dog walking, 30 euros")).toBe(3000);
  expect(typedPrice("A meal-prep plan for students on 30 euros a week")).toBeNull(); // a budget, not a selling price
  expect(typedPrice("a dataset of 140 servo trajectories")).toBeNull();
  expect(priceLevels(20000).map((l) => l.cents)).toEqual([12000, 16000, 20000, 25000]);

  const phone: Need = { ...need, id: "need-phone", text: "iphone for 200$" };
  expect(heuristicBrief(phone).kind).toBe("offer");
  const vs = await variantsLane.generate(phone, 24);
  expect(vs).toHaveLength(24);
  for (const v of vs) expect(() => Variant.parse(v)).not.toThrow();
  expect(vs.every((v) => v.product_type === "other")).toBe(true); // offers of the phone, never a guide about it
  expect(vs.every((v) => /iphone/i.test(v.title))).toBe(true);
  expect(vs.some((v) => v.price_cents === 20000)).toBe(true);
  expect(Math.min(...vs.map((v) => v.price_cents))).toBeLessThan(20000);
  expect(Math.max(...vs.map((v) => v.price_cents))).toBeGreaterThan(20000);
  expect(vs.every((v) => !v.content_md.includes("outline:"))).toBe(true); // an offer page: nothing gets written or delivered
  expect(await variantsLane.writeContent(vs.slice(0, 2), phone.text)).toEqual(vs.slice(0, 2));
});

test("an offer never mutates into a guide about the product", async () => {
  const phone: Need = { ...need, id: "need-phone", text: "iphone for 200$" };
  const [parent] = await variantsLane.generate(phone, 1);
  for (let k = 0; k < 5; k++) {
    const kids = await variantsLane.mutate({ ...parent, id: `${parent.id}-${k}` }, 4);
    expect(kids.every((c) => c.product_type === "other" && /iphone/i.test(c.title))).toBe(true);
  }
});

test("a digital idea keeps the product-type spread, and a typed price is among the prices", async () => {
  const { heuristicBrief } = await import("@/variants");
  const plan: Need = { ...need, id: "need-plan", text: "a weekly meal-prep plan PDF for student athletes for €12" };
  expect(heuristicBrief(plan)).toMatchObject({ kind: "digital", anchor_cents: 1200 });
  const vs = await variantsLane.generate(plan, 24);
  expect(new Set(vs.map((v) => v.product_type)).size).toBe(3);
  expect(vs.filter((v) => v.price_cents === 1200)).toHaveLength(6); // the typed price is one of 4 price levels
  expect(heuristicBrief({ ...plan, origin: "discovery" }).kind).toBe("digital");
});
