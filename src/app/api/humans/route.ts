// GET /api/humans?tree_id=...: the stored synthetic-human panel for an idea (src/sim-buyers/panel.ts).
// `also` (GET: comma list, POST: array) adds up to 2 versions to the shelf, e.g. the Launch card's leader.
// POST {tree_id}: run the panel on the versions on sale now (live mode; about 240 model calls for 120 people).
// Synthetic humans are modelled, not measured: nothing here is written as a sale, an exposure or an order.
import { NextResponse, connection } from "next/server";
import { z } from "zod";
import { panelFor } from "@/sim-buyers/panel";

export const maxDuration = 300;
const Id = z.string().regex(/^[a-z0-9-]{1,64}$/i);

async function answer(tree_id: unknown, run: boolean, alsoRaw: unknown = null) {
  const id = Id.safeParse(tree_id);
  const also = (typeof alsoRaw === "string" ? alsoRaw.split(",") : Array.isArray(alsoRaw) ? alsoRaw : []).filter((x): x is string => Id.safeParse(x).success).slice(0, 2);
  if (!id.success) return NextResponse.json({ ok: false, error: "tree_id required" }, { status: 400 });
  try {
    const a = await panelFor(id.data, { run, also });
    return a ? NextResponse.json({ ok: true, ...a }) : NextResponse.json({ ok: false, error: "no such idea" }, { status: 404 });
  } catch (e) {
    return NextResponse.json({ ok: false, error: String(e).slice(0, 300) }, { status: 500 });
  }
}

export async function GET(req: Request) {
  await connection();
  const q = new URL(req.url).searchParams;
  return answer(q.get("tree_id"), false, q.get("also"));
}

export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as { tree_id?: unknown; also?: unknown };
  return answer(body.tree_id, true, body.also);
}
