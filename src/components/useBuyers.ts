"use client";
import { useEffect, useState } from "react";
import type { AgentDecision } from "@/buyers/agent";

/** Polls GET /api/buyers?tree_id= for the selected branch: agent decisions so far and whether a round is running. */
export function useBuyers(treeId: string | undefined, intervalMs = 700) {
  const [data, setData] = useState<{ tree_id?: string; decisions: AgentDecision[]; running: boolean; inFlight: number }>({ decisions: [], running: false, inFlight: 0 });
  useEffect(() => {
    if (!treeId) return;
    let alive = true;
    const tick = async () => {
      try {
        const res = await fetch(`/api/buyers?tree_id=${encodeURIComponent(treeId)}`, { cache: "no-store" });
        if (!res.ok) return;
        const j = (await res.json()) as { decisions?: AgentDecision[]; running?: boolean; in_flight?: number };
        if (alive) setData({ tree_id: treeId, decisions: j.decisions ?? [], running: !!j.running, inFlight: j.in_flight ?? 0 });
      } catch {}
    };
    tick();
    const t = setInterval(tick, intervalMs);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [treeId, intervalMs]);
  return data.tree_id === treeId ? data : { decisions: [] as AgentDecision[], running: false, inFlight: 0 };
}
