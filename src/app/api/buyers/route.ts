// POST {tree_id, visitsPerVariant?} starts one round of Claude agent buyers (live mode) in the background.
// GET ?tree_id= returns the agent decision log (persona, buy, reason, paid).
import { NextResponse, connection } from "next/server";
import { inFlightCount, runAgentBuyers, readAgentLog } from "@/buyers/agent";

const running = new Set<string>();

export async function POST(req: Request) {
  const { tree_id, visitsPerVariant } = (await req.json()) as { tree_id?: string; visitsPerVariant?: number };
  if (!tree_id) return NextResponse.json({ ok: false, error: "tree_id required" }, { status: 400 });
  if (running.has(tree_id)) return NextResponse.json({ ok: true, already_running: true });
  running.add(tree_id);
  runAgentBuyers({ tree_id, visitsPerVariant })
    .catch((e) => console.error("[agent-buyers]", e))
    .finally(() => { running.delete(tree_id); inFlightCount(tree_id, true); });
  return NextResponse.json({ ok: true, started: true });
}

export async function GET(req: Request) {
  await connection();
  const tree_id = new URL(req.url).searchParams.get("tree_id") ?? undefined;
  return NextResponse.json({ decisions: readAgentLog(tree_id), in_flight: tree_id ? inFlightCount(tree_id) : 0, running: tree_id ? running.has(tree_id) : running.size > 0 });
}
