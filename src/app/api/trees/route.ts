// POST /api/trees {text?, url?, origin?}: a founder idea/URL (or a discovery run) becomes a new tree. Calls evolve only.
import { NextResponse } from "next/server";
import { z } from "zod";
import { evolveLane } from "@/evolve";

const Body = z.object({ text: z.string().max(2000).optional(), url: z.string().url().optional(), origin: z.enum(["founder", "discovery"]).optional() });

export async function POST(req: Request) {
  const parsed = Body.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return NextResponse.json({ ok: false, error: parsed.error.message }, { status: 400 });
  const { text, url } = parsed.data;
  const origin = parsed.data.origin ?? (text?.trim() || url ? "founder" : "discovery");
  if (origin === "founder" && !text?.trim() && !url) return NextResponse.json({ ok: false, error: "text or url required" }, { status: 400 });
  try {
    const tree = await evolveLane.createTree({ text: text?.trim() || undefined, url, origin });
    return NextResponse.json({ ok: true, tree });
  } catch (e) {
    return NextResponse.json({ ok: false, error: String(e).slice(0, 300) }, { status: 500 });
  }
}
