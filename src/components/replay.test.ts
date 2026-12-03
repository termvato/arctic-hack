import { describe, expect, it } from "vitest";
import type { AppState, Variant } from "@/contracts";
import type { AgentDecision } from "@/buyers/agent";
import { mockState } from "@/mock/seed";
import { decisionsAsOf, pickReplayTree, replayClock, replaySpans, replaySpeed, stateAsOf } from "./replay";

const T = (sec: number) => new Date(Date.UTC(2026, 11, 3, 10, 0, sec)).toISOString();
const ms = (sec: number) => Date.parse(T(sec));
const v = (id: string, generation: number, status: Variant["status"], tree_id = "a"): Variant => ({
  id, tree_id, need_id: "n", parent_id: null, generation, product_type: "dataset", title: id, pitch: "", price_cents: 900,
  audience: "", content_md: "", mutation: null, sim: null, status, creem_product_id: null, checkout_url: null,
});
const report = (generation: number, killed: string[], tree_id = "a") => ({ tree_id, generation, rows: [], error: 0.2, twins_alive: 10, killed, cloned: [] });
const decision = (variant_id: string, sec: number): AgentDecision => ({ at: T(sec), tree_id: "a", variant_id, persona: "p", budget_cents: 1000, buy: true, reason: "", paid: true });

// Idea "a": generation 0 sells at 10 s and 20 s, generation 1 at 30 s and 40 s while a1 (carried over) sells at 35 s;
// now at generation 2. Idea "b" is untouched.
const S: AppState = {
  mode: "mock", needs: [], buyer_types: [],
  trees: [{ id: "a", title: "a", origin: "founder", created_at: T(0), generation: 2 }, { id: "b", title: "b", origin: "founder", created_at: T(0), generation: 0 }],
  variants: [v("a0", 0, "dead"), v("a1", 0, "live"), v("a2", 1, "dead"), v("a3", 1, "live"), v("a4", 2, "live"), v("b0", 0, "live", "b")],
  sales: [
    { id: "s1", variant_id: "a1", source: "agent", amount_cents: 900, at: T(10) },
    { id: "s2", variant_id: "a1", source: "agent", amount_cents: 900, at: T(20) },
    { id: "s3", variant_id: "a3", source: "agent", amount_cents: 900, at: T(30) },
    { id: "s5", variant_id: "a1", source: "agent", amount_cents: 900, at: T(35) },
    { id: "s6", variant_id: "a3", source: "agent", amount_cents: 900, at: T(40) },
    { id: "s4", variant_id: "b0", source: "agent", amount_cents: 900, at: T(99) },
  ],
  exposures: [{ variant_id: "a1", source: "agent", views: 10 }, { variant_id: "a3", source: "agent", views: 10 }, { variant_id: "b0", source: "agent", views: 5 }],
  reports: [report(0, ["a0"]), report(1, ["a2"]), report(0, [], "b")],
  twins: [
    { id: "w0", tree_id: "a", weight: 1, alive: false, params: {}, born_generation: 0, died_generation: 1 },
    { id: "w1", tree_id: "a", weight: 1, alive: true, params: {}, born_generation: 0, died_generation: null },
    { id: "w2", tree_id: "a", weight: 1, alive: true, params: {}, born_generation: 1, died_generation: null },
  ],
};

describe("replaySpans", () => {
  it("starts each generation at its versions' first sale or decision; carried-over sales do not stretch the old one", () => {
    expect(replaySpans(S, "a")).toEqual([
      { gen: 0, start: ms(0), end: ms(30) - 1 },
      { gen: 1, start: ms(30), end: ms(40) },
      { gen: 2, start: ms(40) + 1, end: ms(40) + 1 },
    ]);
    expect(replaySpans(S, "a", [decision("a4", 50)]).slice(1)).toEqual([{ gen: 1, start: ms(30), end: ms(50) - 1 }, { gen: 2, start: ms(50), end: ms(50) }]);
    expect(replaySpans(S, "nope")).toEqual([]);
  });

  it("puts a generation with no activity of its own evenly between its neighbours", () => {
    const quiet: AppState = { ...S, trees: [{ ...S.trees[0], generation: 3 }], variants: [...S.variants, v("a5", 3, "live")], sales: [...S.sales.filter((x) => x.variant_id !== "a3"), { id: "s7", variant_id: "a5", source: "agent", amount_cents: 900, at: T(60) }] };
    expect(replaySpans(quiet, "a").map((x) => x.start)).toEqual([ms(0), ms(20), ms(40), ms(60)]);
  });
});

describe("stateAsOf", () => {
  it("cuts versions, reports, sales and twins at the time, and revives versions killed later", () => {
    const c = stateAsOf(S, "a", ms(15));
    expect(c.trees.find((t) => t.id === "a")!.generation).toBe(0);
    expect(c.variants.filter((x) => x.tree_id === "a").map((x) => [x.id, x.status])).toEqual([["a0", "live"], ["a1", "live"]]);
    expect(c.sales.map((x) => x.id)).toEqual(["s1", "s4"]);
    expect(c.reports.filter((r) => r.tree_id === "a")).toEqual([]);
    expect(c.twins.map((x) => [x.id, x.alive])).toEqual([["w0", true], ["w1", true]]);
  });

  it("spreads exposures evenly over their generation's span", () => {
    expect(stateAsOf(S, "a", ms(15)).exposures.map((e) => e.views)).toEqual([5, 5]);
    const g1 = stateAsOf(S, "a", ms(35));
    expect(g1.sales.map((x) => x.id)).toEqual(["s1", "s2", "s3", "s5", "s4"]);
    expect(g1.exposures.map((e) => e.views)).toEqual([10, 5, 5]);
    expect(g1.reports.filter((r) => r.tree_id === "a").map((r) => r.generation)).toEqual([0]);
    expect(g1.variants.find((x) => x.id === "a0")!.status).toBe("dead");
    expect(g1.twins.map((x) => [x.id, x.alive])).toEqual([["w0", true], ["w1", true]]);
  });

  it("never shows fewer visits than the orders already shown", () => {
    const c = stateAsOf(S, "a", ms(30));
    expect(c.sales.filter((x) => x.variant_id === "a3")).toHaveLength(1);
    expect(c.exposures.find((e) => e.variant_id === "a3")!.views).toBe(5);
  });

  it("leaves other ideas alone and is the real state at the end", () => {
    const c = stateAsOf(S, "a", ms(1));
    expect(c.sales.some((x) => x.id === "s4")).toBe(true);
    expect(c.exposures.find((e) => e.variant_id === "b0")!.views).toBe(5);
    expect(c.reports.some((r) => r.tree_id === "b")).toBe(true);
    expect(stateAsOf(S, "a", ms(99))).toBe(S);
  });

  it("cuts agent decisions to the time and the versions on sale", () => {
    const ds = [decision("a1", 5), decision("a1", 18), decision("a3", 35)];
    expect(decisionsAsOf(ds, stateAsOf(S, "a", ms(10), ds), ms(10)).map((d) => d.at)).toEqual([T(5)]);
    expect(decisionsAsOf(ds, stateAsOf(S, "a", ms(36), ds), ms(36))).toHaveLength(3);
  });

  it("replays the seeded fixture from its first generation to the real state", () => {
    const s = mockState();
    const spans = replaySpans(s, "tree-1");
    expect(spans.map((x) => x.gen)).toEqual([0, 1, 2]);
    for (let k = 1; k < spans.length; k++) expect(spans[k].start).toBeGreaterThan(spans[k - 1].end);
    const first = stateAsOf(s, "tree-1", replayClock(spans, 0));
    expect(new Set(first.variants.map((x) => x.generation))).toEqual(new Set([0]));
    expect(first.reports).toEqual([]);
    expect(stateAsOf(s, "tree-1", replayClock(spans, 1))).toBe(s);
  });
});

describe("replay clock", () => {
  const spans = replaySpans(S, "a");
  it("gives every generation an equal slot, moving then holding", () => {
    expect(replayClock(spans, 0)).toBe(ms(0));
    expect(replayClock(spans, 0.9 / 3)).toBe(ms(30) - 1);
    expect(replayClock(spans, 1 / 3)).toBe(ms(30));
    expect(replayClock(spans, 1.4 / 3)).toBeCloseTo(ms(35), 0);
    expect(replayClock(spans, 1)).toBe(ms(40) + 1);
    expect(replayClock(spans, 2)).toBe(ms(40) + 1);
    expect(replayClock([], 0.5)).toBe(0);
  });

  it("is monotonic", () => {
    let last = -Infinity;
    for (let u = 0; u <= 1; u += 0.01) { const t = replayClock(spans, u); expect(t).toBeGreaterThanOrEqual(last); last = t; }
  });

  it("states the speed-up honestly", () => {
    expect(replaySpeed(spans, 60)).toBe("0.7x");
    expect(replaySpeed([{ gen: 0, start: 0, end: 3_600_000 }], 60)).toBe("60x");
  });
});

describe("pickReplayTree", () => {
  it("keeps the selected idea with 2 judged generations, else takes the most judged one", () => {
    expect(pickReplayTree(S, "a")).toBe("a");
    expect(pickReplayTree(S, "b")).toBe("a");
    expect(pickReplayTree(S, undefined)).toBe("a");
    expect(pickReplayTree(S, "a", "b")).toBe("b");
    expect(pickReplayTree(S, "a", "missing")).toBe("a");
  });
});
