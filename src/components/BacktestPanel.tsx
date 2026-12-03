"use client";
import { useEffect, useState } from "react";
import { Label, type Kind } from "./Label";

type Json = Record<string, unknown>;
type Pair = { predicted: number; actual: number; label: string | undefined };

const kindOf = (key: string): Kind => (/pred|model|sim/i.test(key) ? "modelled" : "measured");
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);

/** Predicted vs real pairs, whatever the route calls them. */
function pairsOf(j: Json): Pair[] {
  const rows = [j.rows, j.pairs, j.results, j.variants].find(Array.isArray) as Json[] | undefined;
  return (rows ?? [])
    .map((r) => ({
      predicted: num(r.predicted) ?? num(r.predicted_rate) ?? num(r.p_buy) ?? num(r.sim),
      actual: num(r.actual) ?? num(r.real) ?? num(r.actual_rate) ?? num(r.real_rate),
      label: typeof r.title === "string" ? r.title : typeof r.id === "string" ? r.id : undefined,
    }))
    .filter((p): p is Pair => p.predicted !== null && p.actual !== null);
}

/** Slot for GET /api/backtest: renders nothing until the route exists (404) or if it fails. */
export function BacktestPanel({ treeId }: { treeId?: string }) {
  const [data, setData] = useState<Json | null>(null);
  useEffect(() => {
    let alive = true;
    const tick = async () => {
      try {
        const res = await fetch(`/api/backtest${treeId ? `?tree_id=${encodeURIComponent(treeId)}` : ""}`, { cache: "no-store" });
        const ok = res.ok && (res.headers.get("content-type") ?? "").includes("json");
        const j = ok ? ((await res.json()) as Json) : null;
        if (alive) setData(j);
      } catch {
        if (alive) setData(null);
      }
    };
    tick();
    const t = setInterval(tick, 15000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [treeId]);
  if (!data) return null;

  const stats = Object.entries(data).filter(([, v]) => num(v) !== null).slice(0, 4) as [string, number][];
  const pairs = pairsOf(data);
  const max = Math.max(0.05, ...pairs.flatMap((p) => [p.predicted, p.actual])) * 1.1;
  const S = 120;
  return (
    <div className="flex min-w-0 flex-col gap-3">
      <span className="text-base">Backtest</span>
      <div className="flex gap-6">
        {pairs.length > 0 && (
          <svg width={S} height={S} viewBox={`0 0 ${S} ${S}`} className="shrink-0">
            <line x1={0} y1={S} x2={S} y2={0} stroke="#d2d2d7" />
            <line x1={0} y1={S - 0.5} x2={S} y2={S - 0.5} stroke="#d2d2d7" />
            {pairs.map((p, i) => (
              <circle key={i} cx={(p.predicted / max) * S} cy={S - (p.actual / max) * S} r={4} fill="#8e8e93">
                <title>{`${p.label ?? ""} predicted ${p.predicted.toFixed(3)} (modelled) · real ${p.actual.toFixed(3)} (measured)`}</title>
              </circle>
            ))}
          </svg>
        )}
        <div className="flex flex-col gap-1">
          {stats.map(([k, v]) => (
            <span key={k} className="text-sm text-ink-2">
              {k.replace(/_/g, " ")} <span className="text-xl font-semibold text-ink">{Number.isInteger(v) ? v : v.toFixed(3)}</span>
              <Label kind={kindOf(k)} />
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
