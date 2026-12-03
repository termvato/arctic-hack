import { afterEach, beforeEach, expect, test } from "vitest";
import type { BuyerType, Variant } from "@/contracts";
import { buildPrompt, mockDecide, parseDecision, samplePersonas, simulateMarket, systemFor, type Proof } from "@/sim-buyers";

const bts: BuyerType[] = [
  { id: "bt-1", need_id: "n", label: "budget freelancer", kind: "human", share: 0.4, wtp_median_cents: 900, wtp_spread: 0.5, cares_about: ["price"], evidence_urls: [] },
  { id: "bt-2", need_id: "n", label: "busy agency owner", kind: "human", share: 0.35, wtp_median_cents: 2900, wtp_spread: 0.6, cares_about: ["time", "trust"], evidence_urls: [] },
  { id: "bt-3", need_id: "n", label: "procurement agent", kind: "agent", share: 0.25, wtp_median_cents: 1500, wtp_spread: 0.3, cares_about: ["spec", "price"], evidence_urls: [] },
];

const variant = (i: number, price_cents: number): Variant => ({
  id: `v-${i}`,
  tree_id: "t",
  need_id: "n",
  parent_id: null,
  generation: 0,
  product_type: "template",
  title: `Invoice tracker ${i}`,
  pitch: "Track invoices in Notion. Saves time, fair price.",
  price_cents,
  audience: "freelancers",
  content_md: "",
  mutation: null,
  sim: null,
  status: "sim",
  creem_product_id: null,
  checkout_url: null,
});

const variants = [900, 900, 900, 900, 900, 900].map((p, i) => variant(i, p));

let saved: string | undefined;
beforeEach(() => {
  saved = process.env.DATA_SOURCE;
  process.env.DATA_SOURCE = "mock";
});
afterEach(() => {
  if (saved === undefined) delete process.env.DATA_SOURCE;
  else process.env.DATA_SOURCE = saved;
});

const strip = (r: Awaited<ReturnType<typeof simulateMarket>>) => ({ ...r, ms: 0 });

test("personas follow buyer-type shares and are seeded", () => {
  const ps = samplePersonas(bts, 120, 7);
  expect(ps).toHaveLength(120);
  expect(ps.filter((p) => p.buyer_type_id === "bt-1")).toHaveLength(48);
  expect(ps.filter((p) => p.kind === "agent")).toHaveLength(30);
  expect(samplePersonas(bts, 120, 7)).toEqual(ps);
  const budgets = ps.filter((p) => p.buyer_type_id === "bt-2").map((p) => p.budget_cents).sort((a, b) => a - b);
  const median = budgets[Math.floor(budgets.length / 2)];
  expect(median).toBeGreaterThan(1500);
  expect(median).toBeLessThan(5000);
});

test("mock market is deterministic and offline", async () => {
  const a = await simulateMarket({ variants, buyer_types: bts, seed: 3 });
  const b = await simulateMarket({ variants, buyer_types: bts, seed: 3 });
  expect(a.backend).toBe("mock");
  expect(strip(a)).toEqual(strip(b));
  expect(a.per_variant.reduce((s, v) => s + v.buys, 0)).toBeGreaterThan(0);
  const c = await simulateMarket({ variants, buyer_types: bts, seed: 4 });
  expect(strip(c)).not.toEqual(strip(a));
});

test("social proof raises a variant's buy probability", () => {
  const p = { ...samplePersonas(bts, 1, 1)[0], budget_cents: 1200 };
  const feed = variants.slice(0, 3);
  const none = new Map<string, Proof>();
  const popular = new Map<string, Proof>([["v-1", { bought: 12, comments: ["great value"] }]]);
  const d0 = mockDecide(p, feed, none);
  const d1 = mockDecide(p, feed, popular);
  expect(d1.choice).toBe("v-1");
  expect(d1.p_buy).toBeGreaterThan(d0.p_buy);
  expect(mockDecide(p, feed, popular, false).p_buy).toBe(d0.p_buy); // ablation ignores proof
});

test("social influence concentrates buys on the popular variant", async () => {
  const top = (r: Awaited<ReturnType<typeof simulateMarket>>) => {
    const total = r.per_variant.reduce((s, v) => s + v.buys, 0);
    return Math.max(...r.per_variant.map((v) => v.buys)) / total;
  };
  let withSocial = 0, without = 0;
  for (const seed of [1, 2, 3, 4, 5]) {
    const on = await simulateMarket({ variants, buyer_types: bts, seed, n_personas: 200, rounds: 4 });
    const off = await simulateMarket({ variants, buyer_types: bts, seed, n_personas: 200, rounds: 4, social: false });
    withSocial += top(on);
    without += top(off);
  }
  expect(withSocial).toBeGreaterThan(without);
});

test("parser handles messy LLM output", () => {
  const ids = ["v-1", "v-2", "v-3"];
  expect(parseDecision('{"choice": "v-2", "p_buy": 0.4, "reason": "cheap"}', ids)).toEqual({ choice: "v-2", p_buy: 0.4, reason: "cheap" });
  expect(parseDecision('Sure! ```json\n{"choice": "v-1", "p_buy": "35%", "reason": "ok",}\n``` hope that helps', ids)).toEqual({ choice: "v-1", p_buy: 0.35, reason: "ok" });
  expect(parseDecision('<think>hmm {"choice": "v-3"}</think>{"choice": null, "p_buy": 0.2, "reason": "too pricey"}', ids)).toEqual({ choice: null, p_buy: 0, reason: "too pricey" });
  expect(parseDecision("{'choice': 'v-3', 'p_buy': 60, 'reason': 'fits'}", ids)).toEqual({ choice: "v-3", p_buy: 0.6, reason: "fits" });
  expect(parseDecision('{choice: "[id: v-2]", p_buy: 0.1, reason: "maybe"}', ids)).toEqual({ choice: "v-2", p_buy: 0.1, reason: "maybe" });
  expect(parseDecision('{"choice": "null", "p_buy": 0, "reason": "walk away"}', ids)?.choice).toBeNull();
  expect(parseDecision('choice: v-1, p_buy: 0.25, reason: "truncated', ids)?.choice).toBe("v-1");
  expect(parseDecision('{"choice": "v-9", "p_buy": 0.5, "reason": "x"}', ids)).toBeNull(); // unknown id
  expect(parseDecision("I would not buy anything.", ids)).toBeNull();
  expect(parseDecision('{"choice": "v-1", "reason": "no prob"}', ids)).toBeNull();
});

test("the prompt describes what is in the feed: offers are not called digital products, prices and budgets are not clipped", () => {
  const offer: Variant = { ...variant(7, 20000), product_type: "other", title: "iPhone 11 64GB, Refurbished", pitch: "Refurbished iPhone 11, 12-month warranty.", audience: "students" };
  const digital = variants.slice(0, 2);
  expect(systemFor(digital)).toContain("small digital products");
  expect(systemFor([offer])).toContain("physical products or services");
  expect(systemFor([offer])).not.toContain("digital products");
  expect(systemFor([offer, ...digital])).toContain("digital products and offers of physical products or services");
  // Same bar for buying whatever the kind: the two system prompts differ only in the line that describes the feed.
  const rest = (s: string) => s.split("\n").filter((l) => !l.startsWith("You see a short feed")).join("\n");
  expect(rest(systemFor([offer]))).toBe(rest(systemFor(digital)));

  const rich: BuyerType[] = [{ ...bts[1], wtp_median_cents: 25000 }];
  const p = samplePersonas(rich, 50, 1).sort((a, b) => a.budget_cents - b.budget_cents)[25];
  expect(p.budget_cents).toBeGreaterThan(15000); // a 250 euro median stays a 250 euro median
  const prompt = buildPrompt({ ...p, budget_cents: 25000 }, [offer], new Map());
  expect(prompt).toContain("€200");
  expect(prompt).toContain("€250");
  expect(prompt).toContain("(offer: physical product or service)");
  expect(prompt).not.toContain("(other)");
  expect(buildPrompt(p, digital, new Map())).toContain("(template)");
});
