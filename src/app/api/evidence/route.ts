// GET /api/evidence?tree_id=...: the human-market verdict for an idea, with the retrieved pages behind it.
// First call researches the idea on the live web (Keenable) and caches the result in data/evidence/; later calls are
// instant. POST {tree_id} forces a fresh pass. In fixture mode it serves a recorded example, labelled as recorded.
import { NextResponse, connection } from "next/server";
import { z } from "zod";
import { evidenceFor } from "@/evidence";

const Id = z.string().regex(/^[a-z0-9-]{1,64}$/i);

async function answer(tree_id: unknown, refresh: boolean) {
  const id = Id.safeParse(tree_id);
  if (!id.success) return NextResponse.json({ ok: false, error: "tree_id required" }, { status: 400 });
  try {
    const evidence = await evidenceFor(id.data, { refresh });
    return evidence ? NextResponse.json({ ok: true, evidence }) : NextResponse.json({ ok: false, error: "no such idea" }, { status: 404 });
  } catch (e) {
    return NextResponse.json({ ok: false, error: String(e).slice(0, 300) }, { status: 500 });
  }
}

export async function GET(req: Request) {
  await connection();
  return answer(new URL(req.url).searchParams.get("tree_id"), false);
}

export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as { tree_id?: unknown };
  return answer(body.tree_id, true);
}
