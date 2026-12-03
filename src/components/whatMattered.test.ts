import { describe, expect, it } from "vitest";
import type { BuyerType, Twin, Variant } from "@/contracts";
import { axisEffects } from "@/variants/design";
import { changedParams, headline, leverLine, MIN_VISITS, twinByParam, versionLabel, whatMattered } from "./whatMattered";

let i = 0;
const v = (o: Partial<Variant> & Record<string, unknown>): Variant =>
  ({ id: `v${i++}`, tree_id: "t", need_id: "n", parent_id: null, generation: 0, product_type: "guide", title: "T", pitch: "A guide.", price_cents: 900, audience: "freelancers", content_md: "", mutation: null, sim: null, status: "live", creem_product_id: null, checkout_url: null, ...o }) as Variant;
const L = (audience: string, format: string, pitch: string, price: number) =>
  ({ audience: { id: `audience:${audience}`, label: audience }, format: { id: `format:${format}`, label: format }, pitch: { id: `pitch:${pitch}`, label: pitch }, price: { id: `price:${price}`, label: `€${price / 100}` } });
const maps = (rows: [Variant, number, number][]) => ({ views: new Map(rows.map(([x, n]) => [x.id, n])), sales: new Map(rows.map(([x, , k]) => [x.id, k])) });

describe("whatMattered", () => {
  it("groups by audience, ranks parameters by spread, and greys values with few visits", () => {
    const a = v({ audience: "freelancers", price_cents: 900 }), b = v({ audience: "students", price_cents: 900 }), c = v({ audience: "agencies", price_cents: 900 });
    const { views, sales } = maps([[a, 20, 8], [b, 10, 1], [c, MIN_VISITS - 1, 4]]);
    const m = whatMattered([a, b, c], sales, views);
    const aud = m.rows.find((r) => r.param === "audience")!;
    expect(aud.cells.map((x) => [x.label, x.visits, x.buys, x.few])).toEqual([["freelancers", 20, 8, false], ["students", 10, 1, false], ["agencies", 4, 4, true]]);
    expect(aud.spread).toBeCloseTo(0.4 - 0.1);
    expect(headline(aud)).toBe("Audience moved the buy rate from 10% (n=10) to 40% (n=20)");
    expect(m.rows.find((r) => r.param === "price")!.spread).toBeNull();
    expect(m.ranked).toEqual(["audience"]);
    expect(m.visits).toBe(34);
  });

  it("names the biggest lever and where price came", () => {
    expect(leverLine(["audience", "format", "price"])).toBe("Biggest lever so far: audience. Price came third.");
    expect(leverLine(["price", "wording"])).toBe("Biggest lever so far: price. Wording came second.");
    expect(leverLine([])).toMatch(/^Not enough visits yet/);
  });

  it("groups wording by angle when the data has one, else by the pitch verbatim", () => {
    const a = v({ pitch: "Save time.", levels: L("freelancers", "guide", "speed", 900) }), b = v({ pitch: "Get paid.", levels: L("freelancers", "guide", "money", 900) });
    const { views, sales } = maps([[a, 10, 5], [b, 10, 1]]);
    const w = whatMattered([a, b], sales, views).rows.find((r) => r.param === "wording")!;
    expect(w.wordingBy).toBe("angle");
    expect(w.cells.map((x) => x.label)).toEqual(["speed", "money"]);
    const w2 = whatMattered([v({ ...a, levels: undefined }), v({ ...b, levels: undefined, id: b.id })], sales, new Map([[a.id, 10], [b.id, 10]])).rows.find((r) => r.param === "wording")!;
    expect(w2.wordingBy).toBe("pitch");
    const old = v({ pitch: "Old line." });
    const w3 = whatMattered([a, b, old], new Map([...sales, [old.id, 9]]), new Map([[a.id, 10], [b.id, 10], [old.id, 10]])).rows.find((r) => r.param === "wording")!;
    expect(w3.wordingBy).toBe("pitch");
    expect(w3.cells.map((x) => x.label)).toContain("Old line.");
  });

  it("bands many prices into at most four groups", () => {
    const vs = [300, 500, 900, 1500, 1900, 2900, 4900, 9900].map((p) => v({ price_cents: p }));
    const { views, sales } = maps(vs.map((x) => [x, 10, 2] as [Variant, number, number]));
    const price = whatMattered(vs, sales, views).rows.find((r) => r.param === "price")!;
    expect(price.cells.length).toBe(4);
    expect(price.cells.reduce((a, c) => a + c.visits, 0)).toBe(80);
  });

  it("uses recorded level ids when every visited version has one", () => {
    const a = v({ audience: "Freelancers", levels: L("freelancers", "guide", "speed", 900) }), b = v({ audience: "freelance designers", levels: L("freelancers", "template", "speed", 900) }), c = v({ audience: "students", levels: L("students", "guide", "money", 1900) });
    const { views, sales } = maps([[a, 5, 1], [b, 5, 1], [c, 5, 0]]);
    const m = whatMattered([a, b, c], sales, views);
    const aud = m.rows.find((r) => r.param === "audience")!;
    expect(aud.cells.map((x) => [x.label, x.visits])).toEqual([["freelancers", 10], ["students", 5]]);
    expect(versionLabel(v({ product_type: "other", levels: L("freelancers", "bundle", "speed", 900) }))).toContain("bundle");
    // Same per-level numbers as the engine's axisEffects.
    const fx = axisEffects([a, b, c], { sales: [{ variant_id: a.id }, { variant_id: b.id }], exposures: [a, b, c].map((x) => ({ variant_id: x.id, views: 5 })) });
    for (const [param, axis] of [["audience", "audience"], ["format", "format"], ["price", "price"]] as const) {
      const mine = m.rows.find((r) => r.param === param)!.cells.map((x) => [x.label, x.visits, x.buys]).sort();
      const theirs = fx.axes.find((x) => x.axis === axis)!.levels.map((l) => [l.label, l.visits, l.buys]).sort();
      expect(mine).toEqual(theirs);
    }
  });

  it("counts one-axis parent -> child comparisons per axis", () => {
    const p = v({ price_cents: 900 });
    const c1 = v({ parent_id: p.id, generation: 1, price_cents: 500, mutation: "price 9 -> 5" });
    const c2 = v({ parent_id: p.id, generation: 1, audience: "students", pitch: "A guide for students.", mutation: "audience -> students" });
    const c3 = v({ parent_id: p.id, generation: 1, audience: "students", price_cents: 500, changed_axes: ["audience", "price"] });
    const { views, sales } = maps([[p, 10, 3], [c1, 10, 5], [c2, 10, 1], [c3, 10, 9]]);
    const one = whatMattered([p, c1, c2, c3], sales, views).oneAxis;
    expect(one.find((x) => x.param === "price")).toEqual({ param: "price", improved: 1, n: 1 });
    expect(one.find((x) => x.param === "audience")).toEqual({ param: "audience", improved: 0, n: 1 });
  });

  it("reads which axis a child changed from recorded axes, the mutation, or a field diff", () => {
    const p = v({});
    expect(changedParams(v({ mutation: "product_type guide -> tool" }), p)).toEqual(["format"]);
    expect(changedParams(v({ mutation: "offer -> free shipping" }), p)).toEqual(["format"]);
    expect(changedParams(v({ mutation: "pitch rewritten" }), p)).toEqual(["wording"]);
    expect(changedParams(v({ mutation: null, pitch: "New words." }), p)).toEqual(["wording"]);
    expect(changedParams(v({ changed_axes: ["format", "pitch"] }), p)).toEqual(["format", "wording"]);
    expect(versionLabel(p)).toBe("freelancers · guide · €9");
  });

  it("twin per audience: modelled only when the twins carry a fit parameter", () => {
    const a = v({ audience: "freelancers" }), b = v({ audience: "students" });
    const { views, sales } = maps([[a, 10, 4], [b, 20, 2]]);
    const bts: BuyerType[] = [{ id: "b", need_id: "n", label: "freelancers", kind: "human", share: 1, wtp_median_cents: 1500, wtp_spread: 0.5, cares_about: [], evidence_urls: [] }];
    const tw = (params: Record<string, number>): Twin[] => [{ id: "w", tree_id: "t", weight: 1, alive: true, params, born_generation: 0, died_generation: null }];
    const off = twinByParam("audience", [a, b], sales, views, tw({ wtp_scale: 1 }), bts);
    expect(off.modelled).toBe(false);
    expect(off.bars.map((x) => [x.label, x.visits, x.observed, x.predicted])).toEqual([["students", 20, 0.1, null], ["freelancers", 10, 0.4, null]]);
    const on = twinByParam("audience", [a, b], sales, views, tw({ wtp_scale: 1, fit: 1, interest_rate: 0.3 }), bts);
    expect(on.modelled).toBe(true);
    expect(on.bars.find((x) => x.label === "freelancers")!.predicted!).toBeGreaterThan(on.bars.find((x) => x.label === "students")!.predicted!);
    expect(twinByParam("format", [a, b], sales, views, tw({ fit: 1 }), bts).modelled).toBe(false);
  });
});
