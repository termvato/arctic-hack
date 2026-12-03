import { describe, expect, it } from "vitest";
import type { AgentDecision } from "@/buyers/agent";
import type { Variant } from "@/contracts";
import { byModel } from "./ByModel";

const v = (id: string, price_cents: number) => ({ id, title: `v ${id}`, price_cents }) as Variant;
const vs = [v("a", 900), v("b", 2900), v("c", 4900)];
const w = (id: string, title: string, price_cents: number) => ({ id, title, price_cents }) as Variant;
let t = 0;
const d = (engine: AgentDecision["engine"], variant_id: string, buy: boolean, reason = "r"): AgentDecision => ({ at: `2026-12-03T10:00:${String(t++ % 60).padStart(2, "0")}Z`, tree_id: "t", variant_id, persona: "p", engine, budget_cents: 0, buy, reason, paid: buy ? true : null });
const many = (n: number, f: () => AgentDecision) => Array.from({ length: n }, f);

describe("byModel", () => {
  it("counts visits, buys, revenue per visit and the best-earning version per model", () => {
    const rows = [...many(3, () => d("claude", "c", true)), ...many(3, () => d("claude", "a", true)), d("claude", "b", false), d(undefined, "a", false), d("glm", "a", true, "error: boom")];
    const { models } = byModel(rows, vs);
    expect(models.map((m) => m.label)).toEqual(["Claude", "DeepSeek", "Kimi", "GLM"]);
    const c = models[0];
    expect(c).toMatchObject({ visits: 8, bought: 6, rate: 0.75 });
    expect(c.perVisit).toBeCloseTo((3 * 4900 + 3 * 900) / 8);
    expect(c.best?.variant.id).toBe("c");
    expect(models[3]).toMatchObject({ visits: 0, bought: 0, rate: null, perVisit: null, best: null });
  });

  it("grid: model x most-visited versions ordered by price, few visits under 5", () => {
    const more = [...vs, v("d", 100), v("e", 500), v("f", 2000)];
    const rows = [...many(5, () => d("kimi", "c", true)), ...many(2, () => d("kimi", "a", false)), d("claude", "b", true), d("claude", "d", true), d("claude", "e", true), ...many(3, () => d("glm", "f", false))];
    const { versions, cells } = byModel(rows, more);
    expect(versions.map((x) => x.id)).toEqual(["d", "a", "f", "b", "c"]);
    expect(cells[2][4]).toEqual({ n: 5, k: 5, rate: 1, few: false });
    expect(cells[2][1]).toEqual({ n: 2, k: 0, rate: 0, few: true });
    expect(cells[0][4]).toEqual({ n: 0, k: 0, rate: null, few: true });
  });

  it("same listing at different prices: only titles tested at 2+ prices, pooled over models", () => {
    const ws = [w("x1", "Tracker", 900), w("x2", "Tracker", 1900), w("y", "Checklist", 500)];
    const rows = [d("claude", "x1", true), d("kimi", "x1", false), d("glm", "x2", true), d("claude", "y", true)];
    expect(byModel(rows, ws).sameListing).toEqual([{ title: "Tracker", prices: [{ price_cents: 900, n: 2, k: 1, rate: 0.5 }, { price_cents: 1900, n: 1, k: 1, rate: 1 }] }]);
    expect(byModel(rows.slice(0, 2), ws).sameListing).toEqual([]);
  });

  it("headline: compares models only on the same version with 5+ visits each", () => {
    const disagree = [...many(5, () => d("claude", "c", true)), ...many(4, () => d("deepseek", "c", false)), d("deepseek", "c", true), ...many(5, () => d("kimi", "a", true))];
    expect(byModel(disagree, vs).headline).toBe("Models disagree on “v c” at €49: Claude bought 5 of 5, DeepSeek 1 of 5");
    const agree = [...many(5, () => d("claude", "b", true)), ...many(6, () => d("kimi", "b", true)), ...many(4, () => d("glm", "b", false))];
    expect(byModel(agree, vs).headline).toBe("Models agree so far on “v b” at €29");
    const unpaired = [...many(5, () => d("claude", "c", true)), ...many(5, () => d("deepseek", "a", false)), ...many(4, () => d("kimi", "c", false))];
    expect(byModel(unpaired, vs).headline).toBe("Not enough paired visits to compare models yet");
  });
});
