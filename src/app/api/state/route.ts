import { NextResponse, connection } from "next/server";
import { load, mode } from "@/db";
import { mockState } from "@/mock/seed";

export async function GET() {
  await connection(); // always read fresh state, never prerender
  const s = load();
  if (mode() === "mock" && s.trees.length === 0) return NextResponse.json(mockState());
  // The dashboard never reads the full product text (title, pitch and price are enough), and it is over half of the
  // variants payload (1.1 MB of 4.3 MB on 3 Dec). Leaving it out keeps the poll light enough to run often during a run.
  return NextResponse.json({ ...s, variants: s.variants.map((v) => (v.content_md ? { ...v, content_md: "" } : v)) });
}
