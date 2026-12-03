// Kirill's lane: evolve. The generation loop, and the only thing /api/trees calls.
// createTree:    need -> world.build -> N variants -> world.score -> launch top 4 + 1 most uncertain on CREEM.
// runGeneration: read real sales/views of live variants -> world.update (twins die) -> kill / pick winners
//                -> 2 children per winner -> top the sim pool up to N -> rescore -> launch the next shelf.
// Rules set by the lead at 10:55 (judges are the buyers): live = top 4 by p_buy + 1 highest uncertainty, max 6 cards;
// kill = live with views >= 3 and 0 sales; winners = top 2 by real rate, 2 children each; pool N = 24.
import type { AppState, CreemLane, EvolveLane, GenerationReport, NeedsLane, Sale, Exposure, Tree, Variant, WorldLane } from "@/contracts";
import { load, mode, update } from "@/db";
import { creemLane } from "@/creem";
import { needsLane } from "@/needs";
import { variantsLane, type VariantsLaneX } from "@/variants";
import { stubWorld } from "./stubWorld";
import { rngFrom, stableId } from "./util";

export const RULES = { poolSize: 24, top: 4, uncertain: 1, maxCards: 6, killMinViews: 3, winners: 2, childrenPerWinner: 2 } as const;

export type EvolveDeps = {
  needs: NeedsLane;
  variants: VariantsLaneX;
  world: WorldLane;
  creem: Pick<CreemLane, "launch">;
  store: { load: () => AppState; update: (fn: (s: AppState) => void) => AppState };
  mode: () => "mock" | "live";
  now: () => string;
};

/** Pick the next shelf: the `top` best by p_buy, then the most uncertain of the rest. Ties break on id (deterministic). */
export function selectLaunches(pool: Variant[], slots: number = RULES.top + RULES.uncertain): Variant[] {
  if (slots <= 0) return [];
  const nUnc = slots >= 2 ? RULES.uncertain : 0;
  const nTop = Math.min(RULES.top, slots - nUnc);
  const byP = [...pool].sort((a, b) => (b.sim?.p_buy ?? 0) - (a.sim?.p_buy ?? 0) || a.id.localeCompare(b.id));
  const top = byP.slice(0, nTop);
  const rest = byP.slice(nTop).sort((a, b) => (b.sim?.uncertainty ?? 0) - (a.sim?.uncertainty ?? 0) || a.id.localeCompare(b.id));
  return [...top, ...rest.slice(0, nUnc)];
}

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
      const { buyer_types, twins } = await deps.world.build(need);
      const scored = await deps.world.score(await deps.variants.generate(need, RULES.poolSize), twins, buyer_types);
      const launched = new Map((await launchAll(deps, selectLaunches(scored))).map((v) => [v.id, v]));
      const variants = scored.map((v) => launched.get(v.id) ?? v);
      deps.store.update((s) => {
        s.mode = deps.mode();
        s.trees.push(tree);
        s.needs.push(need);
        s.buyer_types.push(...buyer_types);
        s.twins.push(...twins);
        s.variants.push(...variants);
      });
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

      // 4. Next pool: 2 children per winner + unlaunched sims, topped up with fresh variants to N.
      const children = (await Promise.all(winners.map((id) => deps.variants.mutate(live.find((v) => v.id === id)!, RULES.childrenPerWinner)))).flat();
      const sims = mine.filter((v) => v.status === "sim");
      let fresh: Variant[] = [];
      const short = RULES.poolSize - children.length - sims.length;
      const need = s.needs.find((n) => n.tree_id === tree_id);
      if (short > 0 && need) fresh = await deps.variants.generate(need, short, { generation: gen + 1 });
      const pool = await deps.world.score([...children, ...sims, ...fresh], upd.twins, buyer_types);

      // 5. Launch the next shelf into the free card slots.
      const slots = Math.min(RULES.top + RULES.uncertain, RULES.maxCards - carried.length);
      const launched = new Map((await launchAll(deps, selectLaunches(pool, slots))).map((v) => [v.id, v]));
      const nextPool = pool.map((v) => launched.get(v.id) ?? v);

      const report: GenerationReport = { tree_id, generation: gen, rows, error: upd.error, twins_alive: upd.twins.filter((t) => t.alive).length, killed, cloned: winners };

      // 6. Write back in one step, merging by id so sales the webhook wrote meanwhile are kept.
      deps.store.update((st) => {
        const byId = new Map(nextPool.map((v) => [v.id, v]));
        st.variants = st.variants.map((v) => (status.has(v.id) ? { ...v, status: status.get(v.id)! } : byId.get(v.id) ?? v));
        const known = new Set(st.variants.map((v) => v.id));
        st.variants.push(...nextPool.filter((v) => !known.has(v.id)));
        const twinById = new Map(upd.twins.map((t) => [t.id, t]));
        st.twins = st.twins.map((t) => twinById.get(t.id) ?? t);
        st.reports.push(report);
        const t = st.trees.find((x) => x.id === tree_id)!;
        t.generation = gen + 1;
      });
      return report;
    },
  };
}

// Default wiring. Swap stubWorld for Vato's `worldLane` from "@/world" once it lands on main.
export const evolveLane: EvolveLane = createEvolve({
  needs: needsLane,
  variants: variantsLane,
  world: stubWorld,
  creem: creemLane,
  store: { load, update },
  mode,
  now: () => new Date().toISOString(),
});
