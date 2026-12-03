// POST /api/trees/:id/generation: run one generation (judge sales, kill/clone, launch the next shelf). Calls evolve only.
import { NextResponse } from "next/server";
import { evolveLane } from "@/evolve";

export async function POST(_req: Request, ctx: RouteContext<"/api/trees/[id]/generation">) {
  const { id } = await ctx.params;
  try {
    const report = await evolveLane.runGeneration(id);
    return NextResponse.json({ ok: true, report });
  } catch (e) {
    const msg = String(e);
    return NextResponse.json({ ok: false, error: msg.slice(0, 300) }, { status: msg.includes("no tree") ? 404 : 500 });
  }
}
