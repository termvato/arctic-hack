"use client";
import { useEffect, useState } from "react";
import { Label } from "./Label";

type Ci = { est: number | null; lo: number | null; hi: number | null };
type Method = { id: string; label: string; spearman?: Ci; auroc?: Ci; leak_count?: number };
type Backtest = { n?: number; mode?: string; methods?: Method[] };

/** Point estimate with its bootstrap interval on a hairline track from lo..hi of the scale. */
function Est({ ci, min, max }: { ci: Ci | undefined; min: number; max: number }) {
  if (ci?.est == null) return <span className="text-ink-3">–</span>;
  const { est, lo, hi } = ci;
  const x = (v: number) => `${((Math.max(min, Math.min(max, v)) - min) / (max - min)) * 100}%`;
  return (
    <span className="flex items-center gap-2" title={lo != null && hi != null ? `${est.toFixed(2)} (90% CI ${lo.toFixed(2)} to ${hi.toFixed(2)})` : est.toFixed(2)}>
      <span className="relative h-2.5 w-20 shrink-0">
        <span className="absolute inset-x-0 top-1/2 h-px bg-[#e5e5ea]" />
        {lo != null && hi != null && (
          <span className="absolute top-1/2 h-px bg-ink-3" style={{ left: x(lo), width: `calc(${x(hi)} - ${x(lo)})` }} />
        )}
        <span className="absolute top-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-ink" style={{ left: x(est) }} />
      </span>
      <span className="w-10 text-right tabular-nums">{est.toFixed(2)}</span>
    </span>
  );
}

/** GET /api/backtest: each method's rank correlation and AUROC on real launches, and how many evidence pages leaked
 * past the as-of date. Renders nothing if the route is missing (404) or fails. */
export function BacktestPanel() {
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
  const methods = data?.methods ?? [];
  if (!methods.length) return null;

  return (
    <div className="flex min-w-0 flex-col gap-2">
      <div className="text-base">
        Backtest <span className="text-ink-2">· {data?.n ?? "?"} real launches</span>
        <Label kind="measured" />
        {data?.mode === "mock" && <span className="ml-2 text-sm uppercase tracking-wider text-ink-3">fixture</span>}
      </div>
      <table className="text-sm leading-5">
        <thead className="text-left text-ink-3">
          <tr>
            <th className="pr-4 font-normal">method</th>
            <th className="pr-4 font-normal">Spearman</th>
            <th className="pr-4 font-normal">AUROC</th>
            <th className="text-right font-normal">leaks</th>
          </tr>
        </thead>
        <tbody>
          {methods.map((m) => (
            <tr key={m.id} className="border-t border-[#e5e5ea]">
              <td className="max-w-[16rem] truncate pr-4" title={m.label}>
                {m.label}
              </td>
              <td className="pr-4">
                <Est ci={m.spearman} min={-1} max={1} />
              </td>
              <td className="pr-4">
                <Est ci={m.auroc} min={0} max={1} />
              </td>
              <td className={`text-right tabular-nums ${m.leak_count ? "font-semibold" : "text-ink-2"}`}>{m.leak_count ?? "–"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
