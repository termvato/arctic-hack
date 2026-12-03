// Kirill's lane: evolve. The generation loop, and the only thing /api/trees calls.
// createTree:    need -> world.build -> N variants -> world.score -> world's pickLive chooses 5 -> launch on CREEM.
// runGeneration: read real sales/views of live variants -> world.update (twins die) -> kill / pick winners
//                -> 2 children per winner + fresh variants = N new -> rescore -> pickLive -> launch the next shelf.
//                Children cross the surviving parents or change one or two axes; the axis that explains the most spread
//                in buy rate so far (`axisEffects` over the tree) is the one explored next (docs/VARIANTS.md).
// Rules (lead, 10:55 and 11:13): launches chosen by `pickLive` from @/world (5 per generation, max 6 cards);
// Selection is posterior-based (lead 12:35, REES46: "3 views, 0 sales" kills 79% of good real products):
//   killed  = the world model's Beta posterior says P(rate < half the best live variant's) > 0.9;
//   winners = top 2 by posterior mean among variants with at least one real sale (2 children each);
//   benched = neither, but seen by >= 3 buyers: off the shelf, back to "sim" (not proven bad, so not dead);
//   the rest stay live for another round. N = 24 new variants per generation.
import type { AppState, BuyerType, CreemLane, EvolveLane, GenerationReport, NeedsLane, Sale, Exposure, Tree, Twin, Variant, WorldLane } from "@/contracts";
import { load, mode, update } from "@/db";
import { creemLane } from "@/creem";
import { needsLane } from "@/needs";
import { AXES, axisEffects, variantsLane, type VariantsLaneX } from "@/variants";
import { betaCdf, pickLive, posterior, worldLane } from "@/world";
import { rngFrom, stableId } from "./util";

export const RULES = { poolSize: 24, launches: 5, maxCards: 6, killMinViews: 3, winners: 2, childrenPerWinner: 2, killRatio: 0.5, killProb: 0.9 } as const;

/** Posterior over one variant's true buy rate given k sales in n views (the world lane's `posterior`, a Beta(a, b)). */
export type PosteriorFn = (v: Variant, twins: Twin[], buyer_types: BuyerType[], k: number, n: number) => { mean: number; a: number; b: number };

/**
 * Judge a generation's live shelf from the posteriors (pure, so it can be tested on its own).
 * Only variants that real buyers saw are judged; everything else stays live.
 */
export function judge(rows: GenerationReport["rows"], post: (id: string) => { mean: number; a: number; b: number }) {
  const seen = rows.filter((r) => r.real_views > 0).map((r) => ({ r, p: post(r.variant_id) }));
  const best = Math.max(0, ...seen.map((x) => x.p.mean));
  const pBelow = new Map(seen.map((x) => [x.r.variant_id, betaCdf(RULES.killRatio * best, x.p.a, x.p.b)]));
  const killed = seen.filter((x) => x.p.mean < best && pBelow.get(x.r.variant_id)! > RULES.killProb).map((x) => x.r.variant_id);
  const winners = seen
    .filter((x) => x.r.real_sales > 0 && !killed.includes(x.r.variant_id))
    .sort((a, b) => b.p.mean - a.p.mean || a.r.variant_id.localeCompare(b.r.variant_id))
    .slice(0, RULES.winners)
    .map((x) => x.r.variant_id);
  const benched = seen.filter((x) => !killed.includes(x.r.variant_id) && !winners.includes(x.r.variant_id) && x.r.real_views >= RULES.killMinViews).map((x) => x.r.variant_id);
  return { winners, killed, benched, pBelow };
}

export type EvolveDeps = {
  needs: NeedsLane;
  variants: VariantsLaneX;
  world: WorldLane;
  /** Launch picker; the world lane's `pickLive` in production. */
  pick: (variants: Variant[], twins: Twin[], buyer_types: BuyerType[], k: number) => Variant[];
  /** Posterior over a variant's true rate; the world lane's `posterior` in production. */
  posterior: PosteriorFn;
  creem: Pick<CreemLane, "launch">;
  store: { load: () => AppState; update: (fn: (s: AppState) => void) => AppState };
  mode: () => "mock" | "live";
  now: () => string;
};

/** Real outcome of each live variant: views (human + agent), sales, rate. */
export function outcomes(live: Variant[], sales: Sale[], exposures: Exposure[]): GenerationReport["rows"] {
  return live.map((v) => {
    const views = exposures.filter((e) => e.variant_id === v.id).reduce((a, e) => a + e.views, 0);
    const n = sales.filter((s) => s.variant_id === v.id).length;
    return { variant_id: v.id, predicted_p_buy: v.sim?.p_buy ?? 0, real_views: views, real_sales: n, real_rate: views ? n / views : null };
  });
}

/** Mock mode only: deterministic stand-in for agent buyers visiting and buying live variants. */
function mockReality(live: Variant[], s: AppState, at: string): { sales: Sale[]; exposures: Exposure[] } {
  const sales: Sale[] = [], exposures: Exposure[] = [];
  for (const v of live) {
    if (s.exposures.some((e) => e.variant_id === v.id)) continue;
    const r = rngFrom(`${v.id}|reality`);
    const views = 3 + Math.floor(r() * 6);
    const trueP = Math.min(0.9, 0.08 + (v.sim?.p_buy ?? 0) * (0.5 + r()));
    exposures.push({ variant_id: v.id, source: "agent", views });
    for (let k = 0; k < views; k++) if (r() < trueP) sales.push({ id: stableId("sale-mock", v.id, k), variant_id: v.id, source: "agent", amount_cents: v.price_cents, at });
  }
  return { sales, exposures };
}

/** Step-level progress of the generation run in flight, for the dashboard's status line. In memory only. */
export type GenProgress = { phase: string; done: number; total: number; step: number; steps: number; started: number };
// On globalThis: the generation route writes it and the buyers route reads it, and a dev server may load this module once per route.
const genProgress: Map<string, GenProgress> = ((globalThis as { __genProgress?: Map<string, GenProgress> }).__genProgress ??= new Map());
export function generationProgress(tree_id: string): GenProgress | null {
  return genProgress.get(tree_id) ?? null;
}
const GEN_STEPS = 5;
function step(tree_id: string, n: number, phase: string, total = 0) {
  const prev = genProgress.get(tree_id);
  genProgress.set(tree_id, { phase, done: 0, total, step: n, steps: GEN_STEPS, started: prev?.started ?? Date.now() });
}

async function launchAll(deps: EvolveDeps, vs: Variant[], onLaunched?: () => void): Promise<Variant[]> {
  return Promise.all(
    vs.map(async (v) => {
      try {
        const { creem_product_id, checkout_url } = await deps.creem.launch(v);
        onLaunched?.();
        return { ...v, status: "live" as const, creem_product_id, checkout_url };
      } catch (e) {
        console.error(`[evolve] launch failed for ${v.id}: ${String(e).slice(0, 200)}`);
        return v; // stays "sim"; it can launch next generation
      }
    }),
  );
}

/**
 * Store the full products once they're written. Nothing at runtime reads `content_md` (CREEM, buyers and the dashboard
 * use title, pitch and price), so in live mode this finishes in the background and createTree returns ~10 s sooner
 * (measured: 18 to 20 s awaited vs ~9 s). Mock mode awaits it, so tests stay deterministic. Call after the variants are saved.
 */
function storeContent(deps: EvolveDeps, written: Promise<Variant[]>): Promise<void> {
  const done = written
    .then((ws) => {
      const content = new Map(ws.map((v) => [v.id, v.content_md]));
      deps.store.update((st) => {
        st.variants = st.variants.map((v) => (content.has(v.id) ? { ...v, content_md: content.get(v.id)! } : v));
      });
    })
    .catch((e) => console.error(`[evolve] writing content failed: ${String(e).slice(0, 200)}`));
  return deps.mode() === "mock" ? done : Promise.resolve();
}

export function createEvolve(deps: EvolveDeps): EvolveLane {
  const inFlight = new Map<string, Promise<GenerationReport>>();
  return {
    async createTree(input) {
      const s0 = deps.store.load();
      const tree_id = stableId("tree", s0.trees.length, input.origin, input.text ?? "", input.url ?? "");
      const need =
        input.origin === "founder"
          ? await deps.needs.fromFounder({ text: input.text, url: input.url, tree_id })
          : await deps.needs.discover({ query: input.text, limit: 1 }).then((ns) => {
              if (!ns[0]) throw new Error("discovery found no need");
              return { ...ns[0], id: stableId("need", tree_id, ns[0].id), tree_id };
            });
      need.created_at = deps.now(); // one clock for the whole tree (keeps mock runs byte-identical)
      const tree: Tree = { id: tree_id, title: need.text.slice(0, 80), origin: input.origin, created_at: deps.now(), generation: 0 };
      // Buyer types and variants don't depend on each other: build them in parallel (live: saves ~3 s).
      const [{ buyer_types, twins }, born] = await Promise.all([deps.world.build(need), deps.variants.generate(need, RULES.poolSize)]);
      const scored = await deps.world.score(born, twins, buyer_types);
      const picks = deps.pick(scored, twins, buyer_types, RULES.launches);
      const written = deps.variants.writeContent(picks, need.text); // starts now, runs alongside the launches
      const launched = new Map((await launchAll(deps, picks)).map((v) => [v.id, v]));
      const variants = scored.map((v) => launched.get(v.id) ?? v);
      deps.store.update((s) => {
        s.mode = deps.mode();
        s.trees.push(tree);
        s.needs.push(need);
        s.buyer_types.push(...buyer_types);
        s.twins.push(...twins);
        s.variants.push(...variants);
      });
      await storeContent(deps, written);
      return tree;
    },

    // One generation run per tree at a time: a second call while one is running (two browsers, autopilot plus a click)
    // gets the same run's report instead of judging the same shelf again and writing a duplicate report.
    runGeneration(tree_id) {
      const running = inFlight.get(tree_id);
      if (running) return running;
      const p = runOnce(tree_id).finally(() => {
        inFlight.delete(tree_id);
        genProgress.delete(tree_id);
      });
      inFlight.set(tree_id, p);
      return p;
    },
  };

  async function runOnce(tree_id: string): Promise<GenerationReport> {
      const tree0 = deps.store.load().trees.find((t) => t.id === tree_id);
      if (!tree0) throw new Error(`no tree ${tree_id}`);
      const gen = tree0.generation;

      if (deps.mode() === "mock") {
        deps.store.update((s) => {
          const live = s.variants.filter((v) => v.tree_id === tree_id && v.status === "live");
          const r = mockReality(live, s, deps.now());
          s.sales.push(...r.sales);
          s.exposures.push(...r.exposures);
        });
      }

      // 1. Reality: what the live shelf actually did.
      const s = deps.store.load();
      const mine = s.variants.filter((v) => v.tree_id === tree_id);
      const live = mine.filter((v) => v.status === "live");
      const liveIds = new Set(live.map((v) => v.id));
      const needIds = new Set(s.needs.filter((n) => n.tree_id === tree_id).map((n) => n.id));
      const buyer_types = s.buyer_types.filter((b) => needIds.has(b.need_id));
      const sales = s.sales.filter((x) => liveIds.has(x.variant_id));
      const exposures = s.exposures.filter((x) => liveIds.has(x.variant_id));
      const rows = outcomes(live, sales, exposures);

      // 2. Correct the world model: twins that predicted wrong die.
      const t0 = Date.now();
      step(tree_id, 1, "correcting the market twin from this round's orders");
      const upd = await deps.world.update({ twins: s.twins.filter((t) => t.tree_id === tree_id), buyer_types, variants: live, sales, exposures, generation: gen });

      // 3. Selection from the corrected world model's posteriors (see the header): die only when confidently worse.
      const byId = new Map(live.map((v) => [v.id, v]));
      const rowById = new Map(rows.map((r) => [r.variant_id, r]));
      const { winners, killed, benched } = judge(rows, (id) => {
        const r = rowById.get(id)!;
        return deps.posterior(byId.get(id)!, upd.twins, buyer_types, r.real_sales, r.real_views);
      });
      const status = new Map<string, Variant["status"]>([
        ...winners.map((id) => [id, "winner"] as const),
        ...killed.map((id) => [id, "dead"] as const),
        ...benched.map((id) => [id, "sim"] as const),
      ]);
      const carried = live.filter((v) => !status.has(v.id));

      // 4. Next generation: N new variants = 2 children per winner + fresh ones. Older unlaunched sims stay in the
      //    tree as history but don't compete again.
      const need = s.needs.find((n) => n.tree_id === tree_id);
      const short = RULES.poolSize - winners.length * RULES.childrenPerWinner;
      const mineIds = new Set(mine.map((v) => v.id));
      const effects = axisEffects(mine, { sales: s.sales.filter((x) => mineIds.has(x.variant_id)), exposures: s.exposures.filter((x) => mineIds.has(x.variant_id)) });
      const focus = effects.top ?? AXES[gen % AXES.length];
      const audiences = buyer_types.map((b) => b.label);
      const parents = winners.map((id) => byId.get(id)!);
      const partners = [...parents, ...carried]; // the surviving parents: winners first, then variants staying live
      const t1 = Date.now();
      // Counted as each batch of versions comes back, so the status line moves while the model writes.
      step(tree_id, 2, "writing new versions", winners.length * RULES.childrenPerWinner + Math.max(0, short));
      const wrote = (vs: Variant[]) => {
        const g = genProgress.get(tree_id);
        if (g && g.step === 2) g.done = Math.min(g.total, g.done + vs.length);
        return vs;
      };
      const [kids, fresh] = await Promise.all([
        Promise.all(parents.map((p) => deps.variants.mutate(p, RULES.childrenPerWinner, { audiences, partners, focus, need }).then(wrote))),
        short > 0 && need ? deps.variants.generate(need, short, { generation: gen + 1, audiences }).then(wrote) : Promise.resolve([] as Variant[]),
      ]);
      const children = kids.flat();
      const t2 = Date.now();
      step(tree_id, 3, `the market twin scores ${children.length + fresh.length} versions`);
      const pool = await deps.world.score([...children, ...fresh], upd.twins, buyer_types);

      // 5. Launch the next shelf into the free card slots, chosen by the world model.
      const slots = Math.min(RULES.launches, RULES.maxCards - carried.length);
      const picks = slots > 0 ? deps.pick(pool, upd.twins, buyer_types, slots) : [];
      const written = deps.variants.writeContent(picks, need?.text ?? "");
      const t3 = Date.now();
      step(tree_id, 4, "putting the next versions on sale", picks.length);
      const launched = new Map(
        (
          await launchAll(deps, picks, () => {
            const g = genProgress.get(tree_id);
            if (g && g.step === 4) g.done++;
          })
        ).map((v) => [v.id, v]),
      );
      step(tree_id, 5, "saving the generation");
      if (deps.mode() === "live") console.log(`[evolve] ${tree_id} gen ${gen}: twin update ${((t1 - t0) / 1000).toFixed(1)} s · new versions ${((t2 - t1) / 1000).toFixed(1)} s · scoring ${((t3 - t2) / 1000).toFixed(1)} s · CREEM launches ${((Date.now() - t3) / 1000).toFixed(1)} s`);
      const nextPool = pool.map((v) => launched.get(v.id) ?? v);

      const report: GenerationReport = { tree_id, generation: gen, rows, error: upd.error, twins_alive: upd.twins.filter((t) => t.alive).length, killed, cloned: winners };

      // 6. Write back in one step, merging by id so sales the webhook wrote meanwhile are kept.
      deps.store.update((st) => {
        const byId = new Map(nextPool.map((v) => [v.id, v]));
        // Idempotent per (tree, generation): if another process already judged this generation, write nothing.
        const t = st.trees.find((x) => x.id === tree_id)!;
        if (t.generation !== gen || st.reports.some((r) => r.tree_id === tree_id && r.generation === gen)) return;
        st.variants = st.variants.map((v) => (status.has(v.id) ? { ...v, status: status.get(v.id)! } : byId.get(v.id) ?? v));
        const known = new Set(st.variants.map((v) => v.id));
        st.variants.push(...nextPool.filter((v) => !known.has(v.id)));
        // The update returns this tree's whole ensemble: survivors, twins born this generation (new ids) and the dead.
        st.twins = [...st.twins.filter((t) => t.tree_id !== tree_id), ...upd.twins];
        st.reports.push(report);
        t.generation = gen + 1;
      });
      await storeContent(deps, written);
      return report;
  }
}

// Default wiring: the real lanes.
export const evolveLane: EvolveLane = createEvolve({
  needs: needsLane,
  variants: variantsLane,
  world: worldLane,
  pick: (v, t, b, k) => pickLive(v, t, b, k),
  posterior: (v, t, b, k, n) => posterior(v, t, b, k, n),
  creem: creemLane,
  store: { load, update },
  mode,
  now: () => new Date().toISOString(),
});
