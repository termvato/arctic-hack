"use client";
import type { GenerationReport } from "@/contracts";
import { useCountUp } from "./useCountUp";

/** The one number that matters: how far the world model's error has fallen since its first generation, with the
 * evidence in plain words underneath ("predicted 7.8 sales, got 10"). Before two measured generations, the error itself. */
export function Headline({ reports, from }: { reports: GenerationReport[]; from: string | null }) {
  const errs = [...reports].sort((a, b) => a.generation - b.generation).filter((r) => r.error != null && r.rows.some((x) => x.real_views > 0));
  const first = errs[0]?.error ?? null;
  const last = errs.at(-1)?.error ?? null;
  const drop = first != null && last != null && errs.length > 1 && first > 0 ? (first - last) / first : null;
  const rows = errs.at(-1)?.rows ?? [];
  const predicted = rows.reduce((a, x) => a + x.predicted_p_buy * x.real_views, 0);
  const got = rows.reduce((a, x) => a + x.real_sales, 0);
  const shown = useCountUp(drop != null ? Math.abs(drop) * 100 : last);
  const W = 260, H = 64;
  const max = Math.max(0.01, ...errs.map((r) => r.error!));
  const pts = errs.map((r, i) => [errs.length > 1 ? (i / (errs.length - 1)) * W : W / 2, H - 6 - (r.error! / max) * (H - 12)] as const);
  return (
    <div className="flex flex-wrap items-end gap-x-10 gap-y-4">
      <div>
        <div className="mb-2 text-sm font-medium tracking-wide text-ink-2">Model error vs real buyers {from && <span className="text-ink-3">· {from.length > 34 ? from.slice(0, 33) + "…" : from}</span>}</div>
        <div className="flex items-baseline gap-3 leading-none">
          <span className={`text-[112px] font-semibold tabular-nums tracking-[-0.05em] ${drop != null && drop > 0 ? "text-ink" : "text-ink"}`}>
            {shown == null ? "–" : drop != null ? `${drop > 0 ? "↓" : "↑"}${shown.toFixed(0)}%` : shown.toFixed(3)}
          </span>
        </div>
      </div>
      <div className="mb-4 flex flex-col gap-2">
        {pts.length > 1 && (
          <svg width={W} height={H} className="overflow-visible">
            <path d={pts.map(([x, y], i) => `${i ? "L" : "M"}${x},${y}`).join(" ")} fill="none" stroke="var(--sale)" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" />
            {pts.map(([x, y], i) => <circle key={i} cx={x} cy={y} r={i === pts.length - 1 ? 4.5 : 2.5} fill={i === pts.length - 1 ? "var(--sale)" : "var(--ink-3)"} />)}
          </svg>
        )}
        <div className="text-lg text-ink-2">
          {rows.length ? (
            <>
              predicted <span className="font-semibold text-ink tabular-nums">{predicted.toFixed(1)}</span> sales, got <span className="font-semibold text-ink tabular-nums">{got}</span>
              {last != null && <span className="text-ink-3"> · error {last.toFixed(3)} · {errs.length} generations</span>}
            </>
          ) : (
            "Send buyers, then run a generation, to measure it."
          )}
        </div>
      </div>
    </div>
  );
}
