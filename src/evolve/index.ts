// Kirill's lane: evolve. The generation loop, and the only thing /api/trees calls.
// createTree:    need -> world.build -> N variants -> world.score -> world's pickLive chooses 5 -> launch on CREEM.
// runGeneration: read real sales/views of live variants -> world.update (twins die) -> kill / pick winners
//                -> 2 children per winner + fresh variants = N new -> rescore -> pickLive -> launch the next shelf.
// Rules (lead, 10:55 and 11:13): launches chosen by `pickLive` from @/world (5 per generation, max 6 cards);
// kill = live with views >= 3 and 0 sales; winners = top 2 by real rate, 2 children each; N = 24 new variants per generation.
import type { AppState, BuyerType, CreemLane, EvolveLane, GenerationReport, NeedsLane, Sale, Exposure, Tree, Twin, Variant, WorldLane } from "@/contracts";
import { load, mode, update } from "@/db";
import { creemLane } from "@/creem";
import { needsLane } from "@/needs";
import { variantsLane, type VariantsLaneX } from "@/variants";
import { pickLive, worldLane } from "@/world";
import { rngFrom, stableId } from "./util";

export const RULES = { poolSize: 24, launches: 5, maxCards: 6, killMinViews: 3, winners: 2, childrenPerWinner: 2 } as const;

export type EvolveDeps = {
  needs: NeedsLane;
  variants: VariantsLaneX;
  world: WorldLane;
  /** Launch picker; the world lane's `pickLive` in production. */
  pick: (variants: Variant[], twins: Twin[], buyer_types: BuyerType[], k: number) => Variant[];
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

async function launchAll(deps: EvolveDeps, vs: Variant[]): Promise<Variant[]> {
  return Promise.all(
    vs.map(async (v) => {
      try {
        const { creem_product_id, checkout_url } = await deps.creem.launch(v);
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

    async runGeneration(tree_id) {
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
      const upd = await deps.world.update({ twins: s.twins.filter((t) => t.tree_id === tree_id), buyer_types, variants: live, sales, exposures, generation: gen });

      // 3. Selection. Winners = top 2 sellers by rate. Any other live variant with enough views is out-competed and dies
      //    (0 sales is the lead's kill rule; non-winning sellers also leave the shelf so it stays at max 6 cards).
      //    Variants with too few views stay live for another round.
      const winners = rows.filter((r) => r.real_sales > 0).sort((a, b) => (b.real_rate ?? 0) - (a.real_rate ?? 0) || b.real_sales - a.real_sales || a.variant_id.localeCompare(b.variant_id)).slice(0, RULES.winners).map((r) => r.variant_id);
      const killed = rows.filter((r) => !winners.includes(r.variant_id) && r.real_views >= RULES.killMinViews).map((r) => r.variant_id);
      const status = new Map<string, Variant["status"]>([...winners.map((id) => [id, "winner"] as const), ...killed.map((id) => [id, "dead"] as const)]);
      const carried = live.filter((v) => !status.has(v.id));

      // 4. Next generation: N new variants = 2 children per winner + fresh ones. Older unlaunched sims stay in the
      //    tree as history but don't compete again.
      const need = s.needs.find((n) => n.tree_id === tree_id);
      const short = RULES.poolSize - winners.length * RULES.childrenPerWinner;
      const [kids, fresh] = await Promise.all([
        Promise.all(winners.map((id) => deps.variants.mutate(live.find((v) => v.id === id)!, RULES.childrenPerWinner, { audiences: buyer_types.map((b) => b.label) }))),
        short > 0 && need ? deps.variants.generate(need, short, { generation: gen + 1 }) : Promise.resolve([] as Variant[]),
      ]);
      const children = kids.flat();
      const pool = await deps.world.score([...children, ...fresh], upd.twins, buyer_types);

      // 5. Launch the next shelf into the free card slots, chosen by the world model.
      const slots = Math.min(RULES.launches, RULES.maxCards - carried.length);
      const picks = slots > 0 ? deps.pick(pool, upd.twins, buyer_types, slots) : [];
      const written = deps.variants.writeContent(picks, need?.text ?? "");
      const launched = new Map((await launchAll(deps, picks)).map((v) => [v.id, v]));
      const nextPool = pool.map((v) => launched.get(v.id) ?? v);

      const report: GenerationReport = { tree_id, generation: gen, rows, error: upd.error, twins_alive: upd.twins.filter((t) => t.alive).length, killed, cloned: winners };

      // 6. Write back in one step, merging by id so sales the webhook wrote meanwhile are kept.
      deps.store.update((st) => {
        const byId = new Map(nextPool.map((v) => [v.id, v]));
        st.variants = st.variants.map((v) => (status.has(v.id) ? { ...v, status: status.get(v.id)! } : byId.get(v.id) ?? v));
        const known = new Set(st.variants.map((v) => v.id));
        st.variants.push(...nextPool.filter((v) => !known.has(v.id)));
        // The update returns this tree's whole ensemble: survivors, twins born this generation (new ids) and the dead.
        st.twins = [...st.twins.filter((t) => t.tree_id !== tree_id), ...upd.twins];
        st.reports.push(report);
        const t = st.trees.find((x) => x.id === tree_id)!;
        t.generation = gen + 1;
      });
      await storeContent(deps, written);
      return report;
    },
  };
}

// Default wiring: the real lanes.
export const evolveLane: EvolveLane = createEvolve({
  needs: needsLane,
  variants: variantsLane,
  world: worldLane,
  pick: (v, t, b, k) => pickLive(v, t, b, k),
  creem: creemLane,
  store: { load, update },
  mode,
  now: () => new Date().toISOString(),
});
