import { expect, test } from "vitest";
import { BuyerType as BuyerTypeSchema, Twin as TwinSchema, type BuyerType, type Exposure, type Need, type Sale, type Twin, type Variant } from "@/contracts";
import { PRODUCT_TYPES, predict, rng, worldLane } from "@/world";

const need = (id = "need-x"): Need => ({
  id,
  tree_id: "tree-x",
  text: "a Notion template for tracking freelance invoices",
  source_url: null,
  origin: "founder",
  created_at: "2026-12-03T10:00:00Z",
});

const variant = (i: number, price_cents: number, product_type: Variant["product_type"] = "template"): Variant => ({
  id: `v-${i}`,
  tree_id: "tree-x",
  need_id: "need-x",
  parent_id: null,
  generation: 0,
  product_type,
  title: `Invoice tracker ${i}`,
  pitch: "Simple, fast and trusted by freelancers.",
  price_cents,
  audience: "freelance designers",
  content_md: "",
  mutation: null,
  sim: null,
  status: "sim",
  creem_product_id: null,
  checkout_url: null,
});

const variants = Array.from({ length: 24 }, (_, i) => variant(i, 300 + 200 * i, PRODUCT_TYPES[i % PRODUCT_TYPES.length]));

test("mock build is deterministic and valid", async () => {
  const a = await worldLane.build(need());
  const b = await worldLane.build(need());
  expect(JSON.stringify(a)).toBe(JSON.stringify(b));
  expect(JSON.stringify((await worldLane.build(need("other"))).twins)).not.toBe(JSON.stringify(a.twins));
  a.buyer_types.forEach((x) => BuyerTypeSchema.parse(x));
  a.twins.forEach((x) => TwinSchema.parse(x));
  expect(a.buyer_types.reduce((s, x) => s + x.share, 0)).toBeCloseTo(1, 9);
  expect(new Set(a.buyer_types.map((x) => x.kind))).toEqual(new Set(["human", "agent"]));
  expect(a.twins).toHaveLength(50);
  expect(a.twins.every((t) => t.alive && t.weight === 1 / 50)).toBe(true);
});

test("score is monotone decreasing in price", async () => {
  const { buyer_types, twins } = await worldLane.build(need());
  const prices = [100, 300, 500, 900, 1500, 2900, 5000, 9900, 20000];
  const scored = await worldLane.score(prices.map((p, i) => variant(i, p)), twins, buyer_types);
  for (const v of scored) {
    expect(v.sim!.p_buy).toBeGreaterThan(0);
    expect(v.sim!.p_buy).toBeLessThanOrEqual(1);
    expect(v.sim!.uncertainty).toBeGreaterThan(0);
  }
  for (let i = 1; i < scored.length; i++) expect(scored[i].sim!.p_buy).toBeLessThan(scored[i - 1].sim!.p_buy);
});

/** Synthetic reality from a "true" market: binomial sales on `views` per variant. */
function reality(truth: Record<string, number>, bts: BuyerType[], vs: Variant[], seed: number, views = 200): { sales: Sale[]; exposures: Exposure[] } {
  const r = rng(seed);
  const sales: Sale[] = [], exposures: Exposure[] = [];
  for (const v of vs) {
    const p = predict(truth, v, bts);
    exposures.push({ variant_id: v.id, source: "human", views });
    for (let k = 0; k < views; k++) if (r() < p) sales.push({ id: `s-${seed}-${v.id}-${k}`, variant_id: v.id, source: "human", amount_cents: v.price_cents, at: "2026-12-03T12:00:00Z" });
  }
  return { sales, exposures };
}

/** Weighted mean over alive twins of the mean |log(param / true param)|. */
function paramDistance(twins: Twin[], truth: Record<string, number>): number {
  const alive = twins.filter((t) => t.alive), wsum = alive.reduce((a, t) => a + t.weight, 0);
  const keys = Object.keys(truth);
  return alive.reduce((a, t) => a + (t.weight / wsum) * keys.reduce((b, k) => b + Math.abs(Math.log(t.params[k] / truth[k])), 0) / keys.length, 0);
}

test.each([3, 17, 31, 44])("update learns from reality (truth = twin %i): lower next-round error, survivors closer to truth", async (k) => {
  const { buyer_types, twins } = await worldLane.build(need());
  const truth = twins[k].params;
  const live = variants.filter((_, i) => i % 5 === 0); // the 5 launched variants, one per product type
  const round1 = reality(truth, buyer_types, live, 1 + k);

  const up = await worldLane.update({ twins, buyer_types, variants: live, ...round1, generation: 1 });
  expect(up.error).not.toBeNull();
  const alive = up.twins.filter((t) => t.alive);
  expect(alive).toHaveLength(50);
  expect(alive.reduce((a, t) => a + t.weight, 0)).toBeCloseTo(1, 9);
  expect(up.twins.some((t) => t.died_generation === 1)).toBe(true);
  expect(alive.some((t) => t.born_generation === 1)).toBe(true);
  up.twins.forEach((t) => TwinSchema.parse(t));

  // Next round: children of the launched variants (same type, price moved), fresh sales.
  // Error with the updated twins < error with the prior twins, on the same data. 2000 views keeps binomial noise in the
  // observed rate (~0.005) below the prior's error; at 200 views the truth itself can score worse than a lucky prior.
  const next = live.map((v, j) => ({ ...v, id: `${v.id}-child`, generation: 1, parent_id: v.id, price_cents: Math.round(v.price_cents * (0.7 + 0.15 * j)) }));
  const round2 = reality(truth, buyer_types, next, 100 + k, 2000);
  const before = await worldLane.update({ twins, buyer_types, variants: next, ...round2, generation: 2 });
  const after = await worldLane.update({ twins: up.twins, buyer_types, variants: next, ...round2, generation: 2 });
  expect(after.error!).toBeLessThan(before.error!);
  // And against the true rates (no sampling noise), on all 24 variants.
  const trueErr = async (tw: Twin[]) =>
    (await worldLane.score(variants, tw, buyer_types)).reduce((a, v) => a + Math.abs(v.sim!.p_buy - predict(truth, v, buyer_types)), 0) / variants.length;
  expect(await trueErr(up.twins)).toBeLessThan(await trueErr(twins));
  expect(paramDistance(up.twins, truth)).toBeLessThan(paramDistance(twins, truth));
});

test("update with no views returns null error and unchanged twins", async () => {
  const { buyer_types, twins } = await worldLane.build(need());
  const res = await worldLane.update({ twins, buyer_types, variants, sales: [], exposures: [], generation: 1 });
  expect(res.error).toBeNull();
  expect(res.twins).toBe(twins);
});
