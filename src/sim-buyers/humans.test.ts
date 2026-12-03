import { describe, expect, it } from "vitest";
import type { BuyerType, Variant } from "@/contracts";
import { checkMapped, IN_MARKET, runPanel, sampleHumans, shuffledShelf } from "./humans";
import { byPosition, calibrate, estimate, fitOffset, humanMarket, priorVisits, sameShelf, smooth, spearman, threeReasons, wilson, type Calibration, type HumanRow } from "./humanMath";

const types: BuyerType[] = [
  { id: "a", need_id: "n", label: "freelancer", kind: "human", share: 0.7, wtp_median_cents: 2000, wtp_spread: 0.3, cares_about: ["price", "speed"], evidence_urls: [] },
  { id: "b", need_id: "n", label: "agency owner", kind: "human", share: 0.3, wtp_median_cents: 6000, wtp_spread: 0.3, cares_about: ["trust"], evidence_urls: [] },
  { id: "c", need_id: "n", label: "procurement agent", kind: "agent", share: 0.5, wtp_median_cents: 9000, wtp_spread: 0.3, cares_about: ["spec"], evidence_urls: [] },
];
const variant = (id: string, price_cents: number): Variant => ({ id, tree_id: "t", need_id: "n", parent_id: null, generation: 0, product_type: "guide", title: `Guide ${id}`, pitch: "A guide.", price_cents, audience: "freelancers", content_md: "", mutation: null, sim: null, status: "live", creem_product_id: null, checkout_url: null });
const cal: Calibration = { offset: -2, offset_spread: 0.3, engine: "x", fitted_on: "test", held_out_ratio: 1, shape_transfers: false, prior_visits: 8, prior_reason: "test" };
const logit = (p: number) => Math.log(p / (1 - p)), inv = (x: number) => 1 / (1 + Math.exp(-x));

describe("synthetic humans: sampling", () => {
  it("is the same people for the same seed and different people for another", () => {
    expect(sampleHumans(types, 50, 7)).toEqual(sampleHumans(types, 50, 7));
    expect(sampleHumans(types, 50, 7).map((h) => h.backstory)).not.toEqual(sampleHumans(types, 50, 8).map((h) => h.backstory));
  });
  it("leaves a share of visitors out of the market, and only they have no budget", () => {
    const hs = sampleHumans(types, 2000, 1);
    const share = hs.filter((h) => h.in_market).length / hs.length;
    expect(Math.abs(share - IN_MARKET)).toBeLessThan(0.04);
    for (const h of hs) expect(h.budget_cents === null).toBe(!h.in_market);
  });
  it("draws people from human buyer types only, by share", () => {
    const hs = sampleHumans(types, 3000, 2).filter((h) => h.in_market);
    expect(hs.some((h) => h.buyer_type_id === "c")).toBe(false);
    expect(Math.abs(hs.filter((h) => h.buyer_type_id === "a").length / hs.length - 0.7)).toBeLessThan(0.04);
  });
  it("gives every person a concrete backstory", () => {
    for (const h of sampleHumans(types, 30, 3)) expect(h.backstory).toMatch(/lives in /);
  });
  it("shuffles the shelf per person and keeps every version", () => {
    const shelf = [variant("v1", 500), variant("v2", 900), variant("v3", 1500), variant("v4", 2500)];
    const orders = new Set(Array.from({ length: 40 }, (_, i) => shuffledShelf(shelf, `h${i}`, 1).map((v) => v.id).join()));
    expect(orders.size).toBeGreaterThan(5);
    expect(shuffledShelf(shelf, "h1", 1).map((v) => v.id).sort()).toEqual(["v1", "v2", "v3", "v4"]);
    expect(shuffledShelf(shelf, "h1", 1)).toEqual(shuffledShelf(shelf, "h1", 1));
  });
});

describe("synthetic humans: mapping free text to an intent", () => {
  const text = "Looks decent, but I already have one. I'll bookmark it and leave.";
  it("accepts a decision with a span that is in the text", () => {
    expect(checkMapped({ decision: "consider", option: 2, span: "I'll bookmark it" }, text, 3)).toEqual({ decision: "consider", option: 2, span: "I'll bookmark it", span_ok: true });
  });
  it("flags a span that is not in the text", () => {
    expect(checkMapped({ decision: "pass", option: null, span: "this is a scam" }, text, 3)?.span_ok).toBe(false);
  });
  it("does not count a purchase with no product on a shelf of several", () => {
    expect(checkMapped({ decision: "buy", option: null, span: "Looks decent" }, text, 3)?.decision).toBe("consider");
    expect(checkMapped({ decision: "buy", option: null, span: "Looks decent" }, text, 1)).toMatchObject({ decision: "buy", option: 1 });
  });
  it("rejects unknown decisions and options off the shelf", () => {
    expect(checkMapped({ decision: "maybe", option: 1, span: "x" }, text, 3)).toBeNull();
    expect(checkMapped({ decision: "consider", option: 9, span: "leave" }, text, 3)?.option).toBeNull();
    expect(checkMapped("buy", text, 3)).toBeNull();
  });
  it("a pass is about no product", () => {
    expect(checkMapped({ decision: "pass", option: 2, span: "leave" }, text, 3)?.option).toBeNull();
  });
});

describe("synthetic humans: calibration maths", () => {
  it("recovers a known shift from synthetic to human buy rates", () => {
    const cells = [0.1, 0.2, 0.35, 0.5].map((s) => ({ syn_k: Math.round(s * 400), syn_n: 400, human_n: 100_000, human_k: Math.round(100_000 * inv(logit(smooth(Math.round(s * 400), 400)) - 1.7)) }));
    expect(fitOffset(cells)).toBeCloseTo(-1.7, 2);
  });
  it("calibrate applies the shift and never returns 0 for 0 buys", () => {
    expect(calibrate(40, 200, 0)).toBeCloseTo(smooth(40, 200), 10);
    expect(calibrate(0, 100, -2)).toBeGreaterThan(0);
    expect(calibrate(40, 200, -2)).toBeLessThan(calibrate(40, 200, -1));
  });
  it("Wilson interval brackets the rate and narrows with n", () => {
    const [lo, hi] = wilson(10, 100), [lo2, hi2] = wilson(100, 1000);
    expect(lo).toBeLessThan(0.1); expect(hi).toBeGreaterThan(0.1);
    expect(hi2 - lo2).toBeLessThan(hi - lo);
  });
  it("Spearman: 1 for the same order, -1 for the reverse, null without variation, ties averaged", () => {
    expect(spearman([1, 2, 3, 4, 5], [10, 20, 30, 40, 50])).toBeCloseTo(1, 10);
    expect(spearman([1, 2, 3, 4, 5], [5, 4, 3, 2, 1])).toBeCloseTo(-1, 10);
    expect(spearman([1, 1, 1], [1, 2, 3])).toBeNull();
    expect(spearman([1, 1, 2, 3], [1, 2, 3, 4])!).toBeGreaterThan(0.9);
  });
  it("the prior weight is capped, falls with held-out error and is near zero without shape", () => {
    expect(priorVisits([1, 1, 1], 1, 20)).toBe(20);
    expect(priorVisits([2, 0.5, 3], 1, 20)).toBe(0);
    expect(priorVisits([1.2, 0.9, 1.1], 0.5, 20)).toBeLessThan(priorVisits([1.2, 0.9, 1.1], 0.9, 20));
    expect(priorVisits([1, 1, 1], -0.4, 20)).toBe(1);
    expect(priorVisits([], 1, 20)).toBe(0);
  });
});

describe("synthetic humans: the number the app shows", () => {
  const row = (i: number, decision: HumanRow["decision"], variant_id: string | null): HumanRow => ({ human_id: `h${i}`, engine: "offline", backstory: "b", in_market: true, shelf: [{ variant_id: "v1", position: 1, price_cents: 1000 }, { variant_id: "v2", position: 2, price_cents: 2000 }], variant_id, position: variant_id === "v1" ? 1 : variant_id === "v2" ? 2 : null, price_cents: null, decision, reason: `reason ${i}.`, span: "reason", span_ok: true });
  const rows = [...Array.from({ length: 10 }, (_, i) => row(i, "buy", "v1")), ...Array.from({ length: 5 }, (_, i) => row(10 + i, "consider", "v2")), ...Array.from({ length: 85 }, (_, i) => row(15 + i, "pass", null))];
  it("estimates per 1,000 visitors with a range around it, from buys only", () => {
    const e = estimate(rows, { id: "v1", price_cents: 1000 }, cal)!;
    expect(e).toMatchObject({ n: 100, buy: 10, consider: 0, pass: 90 });
    expect(e.per_1000.sales).toBeCloseTo(1000 * calibrate(10, 100, -2), 8);
    expect(e.per_1000.lo).toBeLessThan(e.per_1000.sales); expect(e.per_1000.hi).toBeGreaterThan(e.per_1000.sales);
    expect(e.revenue_per_1000_cents.mid).toBeCloseTo(e.per_1000.sales * 1000, 6);
    expect(estimate(rows, { id: "v2", price_cents: 2000 }, cal)!.buy).toBe(0);
    expect(estimate(rows, { id: "nope", price_cents: 1 }, cal)).toBeNull();
  });
  it("is a prior: it carries the number alone before the pilot and is outweighed after it", () => {
    const e = estimate(rows, { id: "v1", price_cents: 1000 }, cal)!, s = e.per_1000.sales / 1000;
    expect(humanMarket(e, null, 0, cal)).toMatchObject({ rate: s, from: "synthetic humans", prior_visits: 8 });
    const mid = humanMarket(e, 0.1, 8, cal)!;
    expect(mid.rate).toBeCloseTo((s + 0.1) / 2, 10);
    const late = humanMarket(e, 0.1, 80, cal)!;
    expect(Math.abs(late.rate - 0.1)).toBeLessThan(Math.abs(mid.rate - 0.1));
    expect(late.hi - late.lo).toBeLessThan(mid.hi - mid.lo);
  });
  it("with no weight or no panel, the pilot ranking stands alone", () => {
    const e = estimate(rows, { id: "v1", price_cents: 1000 }, cal)!;
    expect(humanMarket(e, 0.05, 12, { ...cal, prior_visits: 0 })).toMatchObject({ rate: 0.05, from: "pilot ranking" });
    expect(humanMarket(null, 0.05, 12, cal)).toMatchObject({ rate: 0.05, prior_visits: 0 });
    expect(humanMarket(null, null, 0, cal)).toBeNull();
  });
  it("shows a buyer, someone considering and someone who left", () => {
    expect(threeReasons(rows).map((r) => r.decision)).toEqual(["buy", "consider", "pass"]);
  });
  it("never shows an answer that was cut off mid-sentence", () => {
    expect(threeReasons([{ ...rows[0], reason: "I like it but the price at" }, rows[1]]).map((r) => r.human_id)).toEqual(["h1"]);
  });
  it("counts choices by shelf position", () => {
    expect(byPosition(rows)).toEqual([{ position: 1, shown: 100, chosen: 10 }, { position: 2, shown: 100, chosen: 5 }]);
  });
  it("knows when a stored panel is about another shelf", () => {
    const p = { versions: [{ id: "v1", title: "", price_cents: 1000 }, { id: "v2", title: "", price_cents: 2000 }] };
    expect(sameShelf(p, [{ id: "v2", price_cents: 2000 }, { id: "v1", price_cents: 1000 }])).toBe(true);
    expect(sameShelf(p, [{ id: "v1", price_cents: 1200 }, { id: "v2", price_cents: 2000 }])).toBe(false);
  });
});

describe("synthetic humans: the offline panel", () => {
  it("is deterministic, logs every position and makes no model calls", async () => {
    const shelf = [variant("v1", 900), variant("v2", 1900), variant("v3", 4900)];
    const a = await runPanel({ variants: shelf, buyer_types: types, n: 80, seed: 5, offline: true });
    const b = await runPanel({ variants: shelf, buyer_types: types, n: 80, seed: 5, offline: true });
    expect(a.rows).toEqual(b.rows);
    expect(a).toMatchObject({ n: 80, skipped: 0, calls: 0, origin: "offline" });
    for (const r of a.rows) {
      expect(r.shelf.map((s) => s.position)).toEqual([1, 2, 3]);
      expect(r.span_ok).toBe(true);
      if (!r.in_market) expect(r.decision).toBe("pass");
      if (r.decision === "buy") expect(r.variant_id).not.toBeNull();
    }
    expect(a.rows.some((r) => r.decision === "buy")).toBe(true);
    expect(a.rows.filter((r) => r.decision === "pass").length).toBeGreaterThan(a.rows.filter((r) => r.decision === "buy").length);
  });
});
