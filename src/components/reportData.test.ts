import { describe, expect, it } from "vitest";
import type { AgentDecision } from "@/buyers/agent";
import type { AppState, GenerationReport, Variant } from "@/contracts";
import { mockState } from "@/mock/seed";
import type { SimRun } from "./market";
import { buildReport, crowdVsPilot, modelRows, perGeneration, priceCurve, reportText, risks, topRefusals, wilson } from "./reportData";
import { calibration } from "@/world/calibration";

const v = (id: string, price_cents: number, extra: Partial<Variant> = {}): Variant => ({
  id, tree_id: "t", need_id: "n", parent_id: null, generation: 0, product_type: "guide", title: id, pitch: "", price_cents,
  audience: "", sim: null, status: "live", creem_product_id: null, checkout_url: null, ...extra,
} as Variant);
const d = (variant_id: string, buy: boolean, reason: string, engine?: AgentDecision["engine"], persona = "Indie dev (agent)"): AgentDecision => ({
  at: "2026-12-03T10:00:00Z", tree_id: "t", variant_id, persona, engine, budget_cents: 5000, buy, reason, paid: buy ? true : null,
});
const m = (xs: [string, number][]) => new Map(xs);

describe("wilson", () => {
  it("brackets the rate and handles n = 0", () => {
    const r = wilson(3, 10);
    expect(r.rate).toBe(0.3);
    expect(r.lo).toBeGreaterThan(0.1);
    expect(r.hi).toBeLessThan(0.61);
    expect(wilson(0, 0)).toMatchObject({ n: 0, rate: 0 });
  });
});

describe("priceCurve", () => {
  const vs = [v("a", 900), v("b", 1900), v("c", 4900)];
  it("names the best price when revenue per visit peaks inside the tested range", () => {
    const r = priceCurve(vs, m([["a", 5], ["b", 5], ["c", 1]]), m([["a", 4500], ["b", 9500], ["c", 4900]]), m([["a", 10], ["b", 10], ["c", 10]]));
    expect(r.points.map((p) => p.visits.n)).toEqual([10, 10, 10]);
    expect(r.best?.price_cents).toBe(1900);
    expect(r.peakNotFound).toBe(false);
  });
  it("reports peak not found when the highest price earns the most", () => {
    const r = priceCurve(vs, m([["a", 5], ["b", 5], ["c", 5]]), m([["a", 4500], ["b", 9500], ["c", 24500]]), m([["a", 10], ["b", 10], ["c", 10]]));
    expect(r.best?.price_cents).toBe(4900);
    expect(r.peakNotFound).toBe(true);
  });
  it("names no best price when nothing sold", () => {
    const r = priceCurve(vs, m([]), m([]), m([["a", 10], ["b", 10], ["c", 10]]));
    expect(r.best).toBeNull();
    expect(r.peakNotFound).toBe(false);
  });
  it("skips versions with no visits and pools versions at one price", () => {
    const r = priceCurve([v("a", 900), v("a2", 900), v("b", 1900)], m([["a", 1], ["a2", 2]]), m([["a", 900], ["a2", 1800]]), m([["a", 4], ["a2", 6]]));
    expect(r.points).toHaveLength(1);
    expect(r.points[0]).toMatchObject({ versions: 2, visits: { k: 3, n: 10 } });
    expect(r.peakNotFound).toBe(false);
  });
});

describe("who buys and who refuses", () => {
  const ds = [
    d("a", true, "Fits my workflow", "claude"),
    d("a", false, "error: timeout", "kimi"),
    d("a", false, "I can build this myself in a script.", "deepseek"),
    d("a", false, "I could do it myself in an afternoon of work, no need to pay.", "glm"),
    d("a", false, "Too expensive for what it is.", "glm"),
    d("a", false, "Not working on anything like this right now.", "kimi"),
    d("a", true, "Saves me a day", undefined),
  ];
  it("always has four model rows and skips error rows", () => {
    const r = modelRows(ds, [v("a", 900)]);
    expect(r.rows.map((x) => x.key)).toEqual(["claude", "deepseek", "kimi", "glm"]);
    expect(r.rows.find((x) => x.key === "kimi")!.rate.n).toBe(1);
    expect(r.rows.find((x) => x.key === "glm")!.rate).toMatchObject({ k: 0, n: 2 });
  });
  it("groups refusals and quotes one verbatim reason each", () => {
    const r = topRefusals(ds);
    expect(r[0]).toMatchObject({ reason: "can do it myself", count: 2 });
    expect(ds.map((x) => x.reason)).toContain(r[0].quote.text);
    expect(r.every((x) => !x.quote.text.startsWith("error:"))).toBe(true);
    expect(r.length).toBeLessThanOrEqual(3);
  });
});

describe("crowdVsPilot", () => {
  const vs = [v("a", 900), v("b", 4900)];
  const sim = (a: number, b: number): SimRun => ({
    tree_id: "t", generation: 0, at: "", backend: "mock", ms: 1, per_persona: [{ persona_id: "p1" }, { persona_id: "p2" }] as SimRun["per_persona"],
    per_variant: [{ variant_id: "a", views: 20, buys: a, reasons: [] }, { variant_id: "b", views: 20, buys: b, reasons: [] }] as SimRun["per_variant"],
  });
  it("says they disagree when the crowd's rate is outside the agent interval", () => {
    const r = crowdVsPilot(sim(18, 1), vs, m([["a", 1], ["b", 10]]), m([["a", 20], ["b", 20]]))!;
    expect(r.agree).toBe(false);
    expect(r.rows.every((x) => x.disagree)).toBe(true);
    expect(r.crowdLeader?.id).toBe("a");
    expect(r.pilotLeader?.id).toBe("b");
  });
  it("agrees when rates match and leaders match", () => {
    const r = crowdVsPilot(sim(2, 10), vs, m([["a", 2], ["b", 10]]), m([["a", 20], ["b", 20]]))!;
    expect(r.agree).toBe(true);
    expect(r.personas).toBe(2);
  });
  it("ranks and totals only the versions agent buyers visited", () => {
    const s3 = sim(2, 10);
    s3.per_variant.push({ variant_id: "c", views: 20, buys: 20, reasons: [] } as SimRun["per_variant"][number]);
    const r = crowdVsPilot(s3, [...vs, v("c", 9900)], m([["a", 2], ["b", 10]]), m([["a", 20], ["b", 20]]))!;
    expect(r.crowdLeader?.id).toBe("b");
    expect(r.agree).toBe(true);
    expect(r.crowd).toEqual({ views: 40, buys: 12 });
    expect(r.pilot!.n).toBe(40);
  });
  it("is undecided before agent buyers visited", () => {
    expect(crowdVsPilot(sim(2, 10), vs, m([]), m([]))!.agree).toBeNull();
    expect(crowdVsPilot(null, vs, m([]), m([]))).toBeNull();
  });
});

describe("perGeneration", () => {
  it("splits the cumulative calibration back into generations", () => {
    const rep = (generation: number, real_views: number, real_sales: number): GenerationReport => ({
      tree_id: "t", generation, at: "", error: 0, twins_alive: 200, killed: [], cloned: [],
      rows: [{ variant_id: `v${generation}`, predicted_p_buy: 0.1, real_views, real_sales, real_rate: real_sales / real_views }],
    } as unknown as GenerationReport);
    const c = calibration([rep(0, 100, 10), rep(1, 100, 30)]);
    const g = perGeneration(c);
    expect(g.map((x) => x.visits)).toEqual([100, 100]);
    expect(g[0].predicted).toBeCloseTo(10);
    expect(g[1].actual).toBe(30);
    expect(g[1].gapSe!).toBeGreaterThan(2);
  });
});

describe("buildReport on the default fixture", () => {
  const s = mockState();
  const r = buildReport({ state: s, treeId: "tree-1", decisions: [] })!;
  it("has a verdict, measured agent market and modelled human market", () => {
    expect(r.hasPilot).toBe(true);
    expect(r.verdict?.source).toBe("pilot");
    expect(r.agent!.visits).toBe(s.exposures.reduce((a, e) => a + e.views, 0));
    expect(r.agent!.rate.lo).toBeLessThanOrEqual(r.agent!.rate.rate);
    expect(r.human.per1000).toBeGreaterThan(0);
    expect(r.learn.gens.length).toBeGreaterThan(0);
  });
  it("lists data-derived risks with numbers, always including the modelled human number", () => {
    expect(r.risks.some((x) => x.startsWith("The human number is modelled"))).toBe(true);
    expect(r.risks.some((x) => x.startsWith("Agents are not humans"))).toBe(true);
    expect(r.risks.every((x) => /\d/.test(x))).toBe(true);
  });
  it("copies as text without banned wording", () => {
    const t = reportText(r);
    expect(t).toContain("Agent market (measured)");
    expect(t).toContain("Human market (modelled)");
    expect(t).not.toMatch(/real sales|real visits|2\.2x/i);
  });
  it("shows only the twin's prediction before the first pilot", () => {
    const fresh: AppState = { ...s, sales: [], exposures: [], reports: [] };
    const e = buildReport({ state: fresh, treeId: "tree-1", decisions: [] })!;
    expect(e.hasPilot).toBe(false);
    expect(e.verdict?.source).toBe("twin");
    expect(e.agent).toBeNull();
    expect(e.twin!.p).toBeGreaterThan(0);
    expect(risks(e)).toEqual([]);
    expect(reportText(e).match(/After the first pilot\./g)!.length).toBe(5);
  });
  it("counts agent-buyer orders only once visits are tagged as agent ones", () => {
    const tagged: AppState = { ...s, exposures: s.exposures.map((e) => ({ ...e, source: "agent" as const })) };
    const agentSales = s.sales.filter((x) => x.source === "agent").length;
    expect(agentSales).toBeLessThan(s.sales.length);
    expect(buildReport({ state: tagged, treeId: "tree-1", decisions: [] })!.agent!.orders).toBeLessThanOrEqual(agentSales);
  });
  it("returns null for an unknown idea", () => {
    expect(buildReport({ state: s, treeId: "nope", decisions: [] })).toBeNull();
  });
});
