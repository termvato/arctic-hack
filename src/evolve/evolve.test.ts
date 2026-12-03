import { expect, test } from "vitest";
import { AppState, type Variant } from "@/contracts";
import { emptyState } from "@/db";
import { needsLane } from "@/needs";
import { variantsLane } from "@/variants";
import { createEvolve, RULES, selectLaunches } from "@/evolve";
import { stubWorld } from "@/evolve/stubWorld";

function memoryEvolve() {
  let state = emptyState();
  const store = { load: () => structuredClone(state), update: (fn: (s: AppState) => void) => { const s = structuredClone(state); fn(s); state = AppState.parse(s); return s; } };
  const creem = { launch: async (v: Variant) => ({ creem_product_id: `prod_${v.id}`, checkout_url: `https://creem.io/test/product/prod_${v.id}` }) };
  const evolve = createEvolve({ needs: needsLane, variants: variantsLane, world: stubWorld, creem, store, mode: () => "mock", now: () => "2026-12-03T12:00:00.000Z" });
  return { evolve, state: () => state };
}

const v = (id: string, p: number, u: number) => ({ id, sim: { p_buy: p, uncertainty: u } }) as Variant;

test("selectLaunches: top 4 by p_buy + the most uncertain of the rest", () => {
  const pool = [v("a", 0.5, 0), v("b", 0.4, 0), v("c", 0.3, 0), v("d", 0.2, 0), v("e", 0.1, 0.01), v("f", 0.05, 0.9)];
  expect(selectLaunches(pool).map((x) => x.id)).toEqual(["a", "b", "c", "d", "f"]);
  expect(selectLaunches(pool, 2).map((x) => x.id)).toEqual(["a", "f"]);
  expect(selectLaunches(pool, 0)).toEqual([]);
});

test("createTree: need, world, 24 scored variants, 5 live", async () => {
  const { evolve, state } = memoryEvolve();
  const tree = await evolve.createTree({ text: "a planner for dog walkers", origin: "founder" });
  const s = state();
  expect(s.trees).toHaveLength(1);
  expect(s.needs[0].tree_id).toBe(tree.id);
  expect(s.variants).toHaveLength(RULES.poolSize);
  expect(s.variants.every((x) => x.sim)).toBe(true);
  expect(s.variants.filter((x) => x.status === "live")).toHaveLength(5);
  expect(s.twins).toHaveLength(50);
});

test("three generations: kills, winners with children, shelf <= 6, twins die, deterministic", async () => {
  const run = async () => {
    const { evolve, state } = memoryEvolve();
    const tree = await evolve.createTree({ text: "a planner for dog walkers", origin: "founder" });
    const reports = [];
    for (let g = 0; g < 3; g++) reports.push(await evolve.runGeneration(tree.id));
    return { s: state(), reports };
  };
  const { s, reports } = await run();
  expect(reports.map((r) => r.generation)).toEqual([0, 1, 2]);
  expect(s.trees[0].generation).toBe(3);
  expect(s.variants.filter((x) => x.status === "live").length).toBeLessThanOrEqual(RULES.maxCards);
  const winners = s.variants.filter((x) => x.status === "winner");
  expect(winners.length).toBeGreaterThan(0);
  for (const w of winners) expect(s.variants.filter((x) => x.parent_id === w.id)).toHaveLength(RULES.childrenPerWinner);
  expect(s.variants.some((x) => x.status === "dead")).toBe(true);
  expect(reports.at(-1)!.twins_alive).toBeLessThan(50);
  expect(reports.every((r) => r.rows.length > 0)).toBe(true);
  expect(new Set(s.variants.map((x) => x.id)).size).toBe(s.variants.length);
  const again = await run();
  expect(JSON.stringify(again.s)).toBe(JSON.stringify(s));
});

test("runGeneration on an unknown tree fails clearly", async () => {
  await expect(memoryEvolve().evolve.runGeneration("nope")).rejects.toThrow("no tree");
});
