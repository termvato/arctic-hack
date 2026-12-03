import { NextResponse } from "next/server";
import { load, mode } from "@/db";
import { mockState } from "@/mock/seed";

export const dynamic = "force-dynamic";

export async function GET() {
  const s = load();
  if (mode() === "mock" && s.trees.length === 0) return NextResponse.json(mockState());
  return NextResponse.json(s);
}
