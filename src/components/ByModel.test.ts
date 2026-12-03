import { describe, expect, it } from "vitest";
import type { AgentDecision } from "@/buyers/agent";
import type { Variant } from "@/contracts";
import { byModel, priceBands } from "./ByModel";

const v = (id: string, price_cents: number) => ({ id, title: `v ${id}`, price_cents }) as Variant;
const vs = [v("a", 900), v("b", 2900), v("c", 4900)];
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

  it("grid cells: buy rate with n per price band, few visits under 3", () => {
    const { bands, cells } = byModel([...many(3, () => d("kimi", "a", true)), d("kimi", "c", false)], vs);
    expect(bands.map((b) => b.label)).toEqual(["€9", "€49"]);
    expect(cells[2][0]).toEqual({ n: 3, k: 3, rate: 1, few: false });
    expect(cells[2][1]).toMatchObject({ n: 1, few: true });
    expect(cells[0][0]).toEqual({ n: 0, k: 0, rate: null, few: true });
  });

  it("headline: disagree when best prices differ with 5+ visits each, else agree", () => {
    const disagree = [...many(5, () => d("claude", "c", true)), ...many(5, () => d("deepseek", "a", true)), ...many(5, () => d("deepseek", "c", false))];
    expect(byModel(disagree, vs).headline).toBe("Models disagree: Claude buys at €49, DeepSeek stops at €9");
    const agree = [...many(5, () => d("claude", "b", true)), ...many(6, () => d("kimi", "b", true)), ...many(4, () => d("glm", "c", true))];
    expect(byModel(agree, vs).headline).toBe("Models agree so far on “v b” at €29");
    expect(byModel(many(5, () => d("claude", "c", true)), vs).headline).toMatch(/^Not enough visits/);
  });

  it("price bands: one per price up to 6, else 5 bands of neighbouring prices", () => {
    expect(priceBands([900, 900, 100]).map((b) => b.label)).toEqual(["€1", "€9"]);
    const b = priceBands([100, 200, 300, 400, 500, 600, 700, 800, 900, 1000]);
    expect(b).toHaveLength(5);
    expect(b[0]).toMatchObject({ lo: 100, hi: 200, label: "€1–€2" });
    expect(b[4].hi).toBe(1000);
  });
});
