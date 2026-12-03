import { expect, test } from "vitest";
import { AppState, type Variant } from "@/contracts";
import { emptyState } from "@/db";
import { needsLane } from "@/needs";
import { variantsLane, type VariantsLaneX } from "@/variants";
import { createEvolve, judge, RULES } from "@/evolve";
import { N_TWINS, pickLive, posterior, worldLane } from "@/world";

function memoryEvolve(variants: VariantsLaneX = variantsLane) {
  let state = emptyState();
  const store = { load: () => structuredClone(state), update: (fn: (s: AppState) => void) => { const s = structuredClone(state); fn(s); state = AppState.parse(s); return s; } };
  const creem = { launch: async (v: Variant) => ({ creem_product_id: `prod_${v.id}`, checkout_url: `https://creem.io/test/product/prod_${v.id}` }) };
  const evolve = createEvolve({ needs: needsLane, variants, world: worldLane, pick: (a, b, c, k) => pickLive(a, b, c, k), posterior: (v, t, b, k, n) => posterior(v, t, b, k, n), creem, store, mode: () => "mock", now: () => "2026-12-03T12:00:00.000Z" });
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
    for (const id of ids) expect(s.variants.find((v) => v.id === id)!.creem_product_id).toBeTruthy(); // launched (a benched variant is "sim" again but keeps its product)
  }
});

const row = (id: string, k: number, n: number) => ({ variant_id: id, predicted_p_buy: 0.1, real_views: n, real_sales: k, real_rate: n ? k / n : null });
// Beta posteriors in the shape the world lane returns (prior worth up to 20 views around a predicted rate m).
const beta = (m: number, k: number, n: number, k0 = 20) => ({ mean: (k0 * m + k) / (k0 + n), a: k0 * m + k, b: k0 * (1 - m) + n - k });

test("judge: low real rates (REES46-like, ~3%) do not kill on 0/3", () => {
  const rows = [row("a", 1, 8), row("b", 0, 3), row("c", 0, 4)];
  const post = (id: string) => ({ a: beta(0.03, 1, 8), b: beta(0.03, 0, 3), c: beta(0.03, 0, 4) })[id]!;
  const j = judge(rows, post);
  expect(j.killed).toEqual([]); // the old rule would have killed b and c
  expect(j.winners).toEqual(["a"]);
});

test("judge: agent buy rates still produce deaths for clearly worse variants", () => {
  const rows = [row("best", 7, 8), row("ok", 4, 8), row("bad", 0, 8)];
  const post = (id: string) => ({ best: beta(0.5, 7, 8), ok: beta(0.5, 4, 8), bad: beta(0.1, 0, 8) })[id]!;
  const j = judge(rows, post);
  expect(j.killed).toEqual(["bad"]);
  expect(j.winners).toEqual(["best", "ok"]);
});

test("judge: unseen variants are never judged; seen non-winners that are not clearly worse are benched", () => {
  const rows = [row("w1", 3, 4), row("w2", 2, 4), row("mid", 1, 4), row("new", 0, 0)];
  const post = (id: string) => ({ w1: beta(0.4, 3, 4), w2: beta(0.4, 2, 4), mid: beta(0.4, 1, 4), new: beta(0.4, 0, 0) })[id]!;
  const j = judge(rows, post);
  expect(j.winners).toEqual(["w1", "w2"]);
  expect(j.benched).toEqual(["mid"]);
  expect([...j.killed, ...j.winners, ...j.benched]).not.toContain("new");
});

test("runGeneration: concurrent calls for one tree share one run and write one report", async () => {
  const { evolve, state } = memoryEvolve();
  const tree = await evolve.createTree({ text: "a planner for dog walkers", origin: "founder" });
  const [a, b, c] = await Promise.all([evolve.runGeneration(tree.id), evolve.runGeneration(tree.id), evolve.runGeneration(tree.id)]);
  expect(b).toBe(a);
  expect(c).toBe(a);
  const s = state();
  expect(s.reports).toHaveLength(1);
  expect(s.trees[0].generation).toBe(1);
  expect(s.variants.filter((x) => x.generation === 1)).toHaveLength(RULES.poolSize);
  // The guard is released afterwards: the next call is a new generation.
  expect((await evolve.runGeneration(tree.id)).generation).toBe(1);
  expect(state().reports.map((r) => r.generation)).toEqual([0, 1]);
});

test("runGeneration: a generation already judged elsewhere is not written twice", async () => {
  // Two server processes on one store: each has its own in-flight guard, so the write itself must be idempotent.
  let state = emptyState();
  const store = { load: () => structuredClone(state), update: (fn: (s: AppState) => void) => { const s = structuredClone(state); fn(s); state = AppState.parse(s); return s; } };
  const creem = { launch: async (v: Variant) => ({ creem_product_id: `prod_${v.id}`, checkout_url: `https://creem.io/test/product/prod_${v.id}` }) };
  const make = () => createEvolve({ needs: needsLane, variants: variantsLane, world: worldLane, pick: (a, b, c, k) => pickLive(a, b, c, k), posterior: (v, t, b, k, n) => posterior(v, t, b, k, n), creem, store, mode: () => "mock", now: () => "2026-12-03T12:00:00.000Z" });
  const one = make(), two = make();
  const tree = await one.createTree({ text: "a planner for dog walkers", origin: "founder" });
  await Promise.all([one.runGeneration(tree.id), two.runGeneration(tree.id)]);
  expect(state.reports.filter((r) => r.generation === 0)).toHaveLength(1);
  expect(state.trees[0].generation).toBe(1);
  expect(state.variants.filter((x) => x.generation === 1)).toHaveLength(RULES.poolSize);
  expect(new Set(state.variants.map((x) => x.id)).size).toBe(state.variants.length);
});

test("later generations: children change one or two axes and say which; an old stored tree without levels still runs", async () => {
  const { evolve, state } = memoryEvolve();
  const tree = await evolve.createTree({ text: "iphone for 200$", origin: "founder" });
  await evolve.runGeneration(tree.id);
  const kids = state().variants.filter((v) => v.parent_id);
  expect(kids.length).toBeGreaterThan(0);
  for (const k of kids) {
    expect(k.changed_axes!.length).toBeGreaterThanOrEqual(1);
    expect(k.changed_axes!.length).toBeLessThanOrEqual(2);
    expect(k.product_type).toBe("other");
    expect(k.title).toMatch(/iphone/i);
  }

  // The same store as written before the combination design: no levels, no changed_axes.
  const old = memoryEvolve();
  const t2 = await old.evolve.createTree({ text: "a planner for dog walkers", origin: "founder" });
  const stripped = old.state();
  for (const v of stripped.variants) {
    delete v.levels;
    delete v.changed_axes;
  }
  const reloaded = AppState.parse(JSON.parse(JSON.stringify(stripped)));
  expect(reloaded.variants.every((v) => v.levels === undefined)).toBe(true);
  let st = reloaded;
  const store = { load: () => structuredClone(st), update: (fn: (s: AppState) => void) => { const s = structuredClone(st); fn(s); st = AppState.parse(s); return s; } };
  const creem = { launch: async (v: Variant) => ({ creem_product_id: `prod_${v.id}`, checkout_url: `https://creem.io/test/product/prod_${v.id}` }) };
  const e = createEvolve({ needs: needsLane, variants: variantsLane, world: worldLane, pick: (a, b, c, k) => pickLive(a, b, c, k), posterior: (v, t, b, k, n) => posterior(v, t, b, k, n), creem, store, mode: () => "mock", now: () => "2026-12-03T12:00:00.000Z" });
  await e.runGeneration(t2.id);
  const next = st.variants.filter((v) => v.generation === 1);
  expect(next).toHaveLength(RULES.poolSize);
  expect(next.every((v) => v.levels)).toBe(true);
});
