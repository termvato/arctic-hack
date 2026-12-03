import { NextResponse, connection } from "next/server";
import { load, mode } from "@/db";
import { mockState } from "@/mock/seed";

export async function GET() {
  await connection(); // always read fresh state, never prerender
  const s = load();
  if (mode() === "mock" && s.trees.length === 0) return NextResponse.json(mockState());
  return NextResponse.json(s);
}
