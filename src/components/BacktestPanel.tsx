"use client";
import { useState } from "react";
import { Label } from "./Label";
import type { Backtest, Ci } from "./useBacktest";

/** Point estimate with its 90% bootstrap interval on a hairline track from min..max. */
function Est({ ci, min, max, strong }: { ci: Ci | undefined; min: number; max: number; strong?: boolean }) {
  if (ci?.est == null) return <span className="text-ink-3">–</span>;
  const { est, lo, hi } = ci;
  const x = (v: number) => `${((Math.max(min, Math.min(max, v)) - min) / (max - min)) * 100}%`;
  return (
    <span className="flex items-center gap-3" title={lo != null && hi != null ? `${est.toFixed(2)} (90% CI ${lo.toFixed(2)} to ${hi.toFixed(2)})` : est.toFixed(2)}>
      <span className="relative h-3 flex-1">
        <span className="absolute inset-x-0 top-1/2 h-px bg-[var(--hairline)]" />
        <span className="absolute top-0 h-3 w-px bg-hairline" style={{ left: x(0) }} />
        {lo != null && hi != null && <span className="absolute top-1/2 h-[2px] -translate-y-1/2 rounded bg-ink-3" style={{ left: x(lo), width: `calc(${x(hi)} - ${x(lo)})` }} />}
        <span className={`pop absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full ${strong ? "ping bg-accent" : "bg-ink"}`} style={{ left: x(est) }} />
      </span>
      <span className={`w-12 text-right tabular-nums ${strong ? "font-semibold" : ""}`}>{est.toFixed(2)}</span>
    </span>
  );
}

const HEADLINE = [
  { id: "world_rpv", label: "Market twin + Time Machine" },
  { id: "naive", label: "One LLM guess" },
  { id: "price", label: "Price alone" },
];

/** Backtest from GET /api/backtest (fetched once by the dashboard): rank correlation with real launch outcomes.
 * Three headline methods on screen; every method and AUROC behind "All methods". Renders nothing without data. */
export function BacktestPanel({ data }: { data: Backtest | null }) {
  const [all, setAll] = useState(false);
  const methods = data?.methods ?? [];
  if (!methods.length) return null;
  const byId = new Map(methods.map((m) => [m.id, m]));
  const leaks = methods.filter((m) => !m.id.startsWith("leaky")).reduce((a, m) => a + (m.leak_count ?? 0), 0);

  return (
    <div className="flex min-w-0 flex-col gap-3">
      <div className="flex items-baseline justify-between gap-3">
        <div>
          <span className="text-base">Backtest</span>
          <span className="text-ink-2"> · {data?.n ?? "?"} real launches, Jul to Nov 2026</span>
          <Label kind="measured" />
          {data?.mode === "mock" && <span className="ml-2 text-xs uppercase tracking-wider text-ink-3">fixture</span>}
        </div>
        <button type="button" onClick={() => setAll((x) => !x)} className="press shrink-0 text-sm text-ink-2 underline-offset-4 hover:text-ink hover:underline">
          {all ? "Headline" : "All methods"}
        </button>
      </div>
      {!all ? (
        <div className="flex flex-col gap-2.5">
          <div className="flex justify-between text-xs text-ink-3">
            <span>Spearman ρ with real outcomes</span>
            <span>{leaks} leaked pages</span>
          </div>
          {HEADLINE.map((h, i) => (
            <div key={h.id} className="rise grid grid-cols-[10.5rem_minmax(0,1fr)] items-center gap-3 text-sm" style={{ ["--i" as string]: i }}>
              <span className={h.id === "world_rpv" ? "font-medium" : "text-ink-2"}>{h.label}</span>
              <Est ci={byId.get(h.id)?.spearman} min={-1} max={1} strong={h.id === "world_rpv"} />
            </div>
          ))}
        </div>
      ) : (
        <div className="min-h-0 overflow-y-auto">
          <table className="w-full text-sm leading-6">
            <thead className="text-left text-ink-3">
              <tr>
                <th className="pr-3 font-normal">method</th>
                <th className="pr-3 font-normal">ρ</th>
                <th className="pr-3 font-normal">AUROC</th>
                <th className="text-right font-normal">leaks</th>
              </tr>
            </thead>
            <tbody>
              {methods.map((m) => (
                <tr key={m.id} className="border-t border-[var(--hairline)]">
                  <td className="max-w-[12rem] truncate pr-3" title={m.label}>
                    {m.label}
                  </td>
                  <td className="pr-3 tabular-nums">{m.spearman?.est?.toFixed(2) ?? "–"}</td>
                  <td className="pr-3 tabular-nums">{m.auroc?.est?.toFixed(2) ?? "–"}</td>
                  <td className={`text-right tabular-nums ${m.leak_count ? "font-semibold" : "text-ink-2"}`}>{m.leak_count ?? "–"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
