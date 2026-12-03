"use client";
import { useEffect, useState } from "react";
import type { AgentDecision, BuyerProgress } from "@/buyers/agent";
import type { GenProgress } from "@/evolve";

type Buyers = { tree_id?: string; decisions: AgentDecision[]; running: boolean; inFlight: number; progress: BuyerProgress | null; generation: GenProgress | null };
const EMPTY: Buyers = { decisions: [], running: false, inFlight: 0, progress: null, generation: null };

/** Polls GET /api/buyers?tree_id= for the selected branch: agent decisions so far, whether a round is running, and the
 *  step-level progress of the round or generation in flight (for the autopilot status line). */
export function useBuyers(treeId: string | undefined, intervalMs = 400) {
  const [data, setData] = useState<Buyers>(EMPTY);
  useEffect(() => {
    if (!treeId) return;
    let alive = true;
    const tick = async () => {
      try {
        const res = await fetch(`/api/buyers?tree_id=${encodeURIComponent(treeId)}`, { cache: "no-store" });
        if (!res.ok) return;
        const j = (await res.json()) as { decisions?: AgentDecision[]; running?: boolean; in_flight?: number; progress?: BuyerProgress | null; generation?: GenProgress | null };
        if (alive) setData({ tree_id: treeId, decisions: j.decisions ?? [], running: !!j.running, inFlight: j.in_flight ?? 0, progress: j.progress ?? null, generation: j.generation ?? null });
      } catch {}
    };
    tick();
    const t = setInterval(tick, intervalMs);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [treeId, intervalMs]);
  return data.tree_id === treeId ? data : EMPTY;
}
