// Server side of the synthetic-human panel: which shelf an idea's panel sees, running it, and where the result lives.
// Results go to data/humans_<tree_id>.json. They are never written as sales or exposures and never touch the twins.
import fs from "node:fs";
import path from "node:path";
import type { Variant } from "@/contracts";
import { load, mode } from "@/db";
import { mockState } from "@/mock/seed";
import { CALIBRATION, sameShelf, type PanelFile } from "./humanMath";
import { runPanel } from "./humans";
import FIXTURE from "./humans.fixture.json";

const file = (tree_id: string) => path.join(process.cwd(), "data", `humans_${tree_id.replace(/[^A-Za-z0-9_-]/g, "_")}.json`);
const inFlight = new Map<string, Promise<PanelFile | null>>();

/** The shelf: the versions on sale in the idea's current generation; before the first pilot, the twin's five best bets. */
export function shelfFor(variants: Variant[], generation: number, also: string[] = []): Variant[] {
  const cur = variants.filter((v) => v.generation === generation);
  const live = cur.filter((v) => v.status === "live");
  const base = live.length ? live : [...cur].sort((a, b) => (b.sim?.p_buy ?? 0) * b.price_cents - (a.sim?.p_buy ?? 0) * a.price_cents).slice(0, 5);
  // `also`: versions the caller needs a number for even if they are off the shelf now (the Launch card's leader can be
  // a winner from an earlier generation). At most 2 extra, so the shelf stays readable.
  const extra = variants.filter((v) => also.includes(v.id) && !base.some((b) => b.id === v.id)).slice(0, 2);
  return [...base, ...extra];
}

export type PanelAnswer = { panel: PanelFile | null; fresh: boolean; can_run: boolean };

/** The stored panel for an idea (fresh = it is about the shelf on sale now). `run` computes a new one in live mode.
 *  In fixture mode it serves a recorded run of another idea, labelled as recorded. */
export async function panelFor(tree_id: string, opts: { run?: boolean; n?: number; seed?: number; also?: string[] } = {}): Promise<PanelAnswer | null> {
  let s = load();
  if (mode() === "mock" && s.trees.length === 0) s = mockState();
  const tree = s.trees.find((t) => t.id === tree_id);
  if (!tree) return null;
  if (mode() !== "live") return { panel: FIXTURE as PanelFile, fresh: false, can_run: false };
  const shelf = shelfFor(s.variants.filter((v) => v.tree_id === tree_id), tree.generation, opts.also);
  const needs = s.needs.filter((n) => n.tree_id === tree_id);
  const buyer_types = s.buyer_types.filter((b) => needs.some((n) => n.id === b.need_id));
  let stored: PanelFile | null = null;
  try {
    stored = JSON.parse(fs.readFileSync(file(tree_id), "utf8")) as PanelFile;
  } catch {}
  const can_run = shelf.length > 0 && buyer_types.length > 0;
  if (!opts.run || !can_run) return { panel: stored, fresh: !!stored && sameShelf(stored, shelf), can_run };
  // One run per idea at a time: a second caller gets the run already in flight.
  let job = inFlight.get(tree_id);
  if (!job) {
    job = (async () => {
      const res = await runPanel({ variants: shelf, buyer_types, n: opts.n ?? 120, seed: opts.seed ?? tree.generation + 1 });
      if (!res.n) return null;
      const out: PanelFile = {
        tree_id, generation: tree.generation, idea: needs[0]?.text ?? "", at: new Date().toISOString(), origin: "live", engine: res.engine,
        n: res.n, skipped: res.skipped, calls: res.calls, ms: res.ms,
        versions: shelf.map((v) => ({ id: v.id, title: v.title, price_cents: v.price_cents })), rows: res.rows, calibration: CALIBRATION,
      };
      fs.mkdirSync(path.dirname(file(tree_id)), { recursive: true });
      fs.writeFileSync(file(tree_id), JSON.stringify(out, null, 2));
      return out;
    })().finally(() => inFlight.delete(tree_id));
    inFlight.set(tree_id, job);
  }
  const panel = await job;
  return { panel: panel ?? stored, fresh: !!panel, can_run };
}
