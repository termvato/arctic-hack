import { describe, expect, it } from "vitest";
import type { AgentDecision } from "@/buyers/agent";
import { buyRates, latestAgentVisits, simVisits, type SimRun } from "./market";

const d = (at: string, variant_id: string, buy: boolean): AgentDecision => ({ at, tree_id: "t", variant_id, persona: "p", budget_cents: 900, buy, reason: "r", paid: buy ? true : null });

describe("market helpers", () => {
  it("shows only the newest agent round, staggered", () => {
    const v = latestAgentVisits([d("2026-12-03T10:00:00Z", "a", false), d("2026-12-03T11:00:00Z", "b", true), d("2026-12-03T11:00:00Z", "c", false)]);
    expect(v.map((x) => x.variant_id)).toEqual(["b", "c"]);
    expect(v[1].delayMs).toBeGreaterThan(v[0].delayMs);
    expect(latestAgentVisits([])).toEqual([]);
  });

  it("sim visits use the last round, drop walk-aways, keep buys first", () => {
    const row = (persona_id: string, round: number, variant_id: string, buy: boolean) => ({ persona_id, buyer_type_id: "b", variant_id, round, p_buy: 0.1, buy, reason: "", feed: [] });
    const run: SimRun = { tree_id: "t", generation: 0, at: "x", backend: "mock", ms: 1, per_variant: [], per_persona: [row("1", 0, "a", true), row("2", 1, "none", false), row("3", 1, "a", false), row("4", 1, "b", true)] };
    expect(simVisits(run).map((v) => v.who)).toEqual(["4", "3"]);
    expect(simVisits(undefined)).toEqual([]);
  });

  it("rates: modelled from sim, measured from sales over views; null without views", () => {
    const run = { per_variant: [{ variant_id: "a", views: 50, buys: 5, reasons: [] }] } as unknown as SimRun;
    const r = buyRates(["a", "b"], run, new Map([["a", 2]]), new Map([["a", 20]]));
    expect(r[0]).toMatchObject({ sim: 0.1, real: 0.1, sales: 2 });
    expect(r[1]).toMatchObject({ sim: null, real: null });
  });
});
