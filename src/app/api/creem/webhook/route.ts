// CREEM webhook -> Sale. Owner: Vato + Claude (src/creem). Stub until the CREEM lane lands.
import { NextResponse } from "next/server";

export async function POST(req: Request) {
  const raw = await req.text();
  console.log("[creem webhook] received", raw.length, "bytes");
  return NextResponse.json({ ok: true });
}
