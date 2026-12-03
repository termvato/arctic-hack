"use client";
import { useEffect, useState } from "react";

export type Ci = { est: number | null; lo: number | null; hi: number | null };
export type Method = { id: string; label: string; spearman?: Ci; auroc?: Ci; leak_count?: number };
export type Backtest = { n?: number; mode?: string; methods?: Method[] };

/** GET /api/backtest every 30 s. Null when the route is missing or fails. */
export function useBacktest(): Backtest | null {
  const [data, setData] = useState<Backtest | null>(null);
  useEffect(() => {
    let alive = true;
    const tick = async () => {
      try {
        const res = await fetch("/api/backtest", { cache: "no-store" });
        const ok = res.ok && (res.headers.get("content-type") ?? "").includes("json");
        const j = ok ? ((await res.json()) as Backtest) : null;
        if (alive) setData(j);
      } catch {
        if (alive) setData(null);
      }
    };
    tick();
    const t = setInterval(tick, 30000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, []);
  return data;
}

/** The headline method (world model with Time Machine evidence) and the sanity baseline (price alone). */
export const headline = (b: Backtest | null) => ({
  model: b?.methods?.find((m) => m.id === "world_rpv"),
  price: b?.methods?.find((m) => m.id === "price"),
  leaks: b?.methods?.filter((m) => !m.id.startsWith("leaky")).reduce((a, m) => a + (m.leak_count ?? 0), 0) ?? null,
});
