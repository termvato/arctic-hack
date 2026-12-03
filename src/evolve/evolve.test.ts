import { expect, test } from "vitest";
import { AppState, type Variant } from "@/contracts";
import { emptyState } from "@/db";
import { needsLane } from "@/needs";
import { variantsLane, type VariantsLaneX } from "@/variants";
import { createEvolve, RULES } from "@/evolve";
import { N_TWINS, pickLive, worldLane } from "@/world";

function memoryEvolve(variants: VariantsLaneX = variantsLane) {
  let state = emptyState();
  const store = { load: () => structuredClone(state), update: (fn: (s: AppState) => void) => { const s = structuredClone(state); fn(s); state = AppState.parse(s); return s; } };
  const creem = { launch: async (v: Variant) => ({ creem_product_id: `prod_${v.id}`, checkout_url: `https://creem.io/test/product/prod_${v.id}` }) };
  const evolve = createEvolve({ needs: needsLane, variants, world: worldLane, pick: (a, b, c, k) => pickLive(a, b, c, k), creem, store, mode: () => "mock", now: () => "2026-12-03T12:00:00.000Z" });
  return { evolve, state: () => state };
}

test("createTree: need, world, 24 scored variants, 5 live", async () => {
  const { evolve, state } = memoryEvolve();
  const tree = await evolve.createTree({ text: "a planner for dog walkers", origin: "founder" });
  const s = state();
  expect(s.trees).toHaveLength(1);
  expect(s.needs[0].tree_id).toBe(tree.id);
  expect(s.variants).toHaveLength(RULES.poolSize);
  expect(s.variants.every((x) => x.sim)).toBe(true);
  expect(s.variants.filter((x) => x.status === "live")).toHaveLength(5);
  expect(s.twins).toHaveLength(N_TWINS);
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
  // SMC keeps the ensemble at N_TWINS: wrong twins die and are replaced by newborns, which must be stored (not dropped).
  expect(reports.every((r) => r.twins_alive === N_TWINS)).toBe(true);
  expect(s.twins.filter((t) => t.alive)).toHaveLength(N_TWINS);
  expect(s.twins.some((t) => !t.alive && t.died_generation !== null)).toBe(true);
  expect(s.twins.some((t) => t.alive && t.born_generation > 0)).toBe(true);
  expect(reports.every((r) => r.rows.length > 0)).toBe(true);
  expect(new Set(s.variants.map((x) => x.id)).size).toBe(s.variants.length);
  for (let g = 0; g <= 3; g++) expect(s.variants.filter((x) => x.generation === g)).toHaveLength(RULES.poolSize); // N new per generation
  for (let g = 1; g <= 3; g++) expect(s.variants.filter((x) => x.generation === g && x.status !== "sim").length).toBeGreaterThan(0); // each generation launched
  const p = s.variants.map((x) => x.sim!.p_buy);
  expect(Math.max(...p) / Math.min(...p)).toBeGreaterThan(3); // predictions spread, not flat
  const again = await run();
  expect(JSON.stringify(again.s)).toBe(JSON.stringify(s));
});

test("runGeneration on an unknown tree fails clearly", async () => {
  await expect(memoryEvolve().evolve.runGeneration("nope")).rejects.toThrow("no tree");
});

test("full content is written only for the variants that launch, each generation", async () => {
  const written: string[][] = [];
  const spy: VariantsLaneX = { ...variantsLane, writeContent: async (vs, t) => (written.push(vs.map((v) => v.id)), variantsLane.writeContent(vs, t)) };
  const { evolve, state } = memoryEvolve(spy);
  const tree = await evolve.createTree({ text: "a planner for dog walkers", origin: "founder" });
  await evolve.runGeneration(tree.id);
  const s = state();
  expect(written).toHaveLength(2);
  for (const ids of written) {
    expect(ids).toHaveLength(RULES.launches);
    for (const id of ids) expect(s.variants.find((v) => v.id === id)!.status).not.toBe("sim");
  }
});
