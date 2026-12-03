// POST {tree_id} -> run the simulated-buyer market on the tree's current-generation variants.
// Simulated results are NOT real data: they go to data/sim_<tree_id>.json, never into sales/exposures.
import { NextResponse } from "next/server";
import fs from "node:fs";
import path from "node:path";
import { z } from "zod";
import { load, mode } from "@/db";
import { mockState } from "@/mock/seed";
import { simulateMarket } from "@/sim-buyers";

export const maxDuration = 300;

const Body = z.object({
  tree_id: z.string().min(1),
  n_personas: z.number().int().min(1).max(1000).optional(),
  rounds: z.number().int().min(1).max(10).optional(),
  seed: z.number().int().optional(),
});

export async function POST(req: Request) {
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ ok: false, error: "body must be {tree_id}" }, { status: 400 });
  const { tree_id, ...opts } = parsed.data;

  let s = load();
  if (mode() === "mock" && s.trees.length === 0) s = mockState(); // same fallback as GET /api/state
  const tree = s.trees.find((t) => t.id === tree_id);
  if (!tree) return NextResponse.json({ ok: false, error: `unknown tree ${tree_id}` }, { status: 404 });

  const variants = s.variants.filter((v) => v.tree_id === tree_id && v.generation === tree.generation);
  const needIds = new Set(s.needs.filter((n) => n.tree_id === tree_id).map((n) => n.id));
  const buyer_types = s.buyer_types.filter((b) => needIds.has(b.need_id));
  if (!variants.length || !buyer_types.length) {
    return NextResponse.json({ ok: false, error: "tree has no current variants or buyer types" }, { status: 409 });
  }

  const result = await simulateMarket({ variants, buyer_types, ...opts });
  const out = { tree_id, generation: tree.generation, at: new Date().toISOString(), ...result };
  const dir = path.join(process.cwd(), "data");
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, `sim_${tree_id.replace(/[^A-Za-z0-9_-]/g, "_")}.json`), JSON.stringify(out, null, 2));
  return NextResponse.json(out);
}

// GET ?tree_id= -> the last simulated-crowd run stored for the tree, or null.
export async function GET(req: Request) {
  const tree_id = new URL(req.url).searchParams.get("tree_id");
  if (!tree_id) return NextResponse.json(null);
  const file = path.join(process.cwd(), "data", `sim_${tree_id.replace(/[^A-Za-z0-9_-]/g, "_")}.json`);
  try {
    return NextResponse.json(JSON.parse(fs.readFileSync(file, "utf8")));
  } catch {
    return NextResponse.json(null);
  }
}
