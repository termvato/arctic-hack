"use client";
import type { GenerationReport } from "@/contracts";
import { useCountUp } from "./useCountUp";

/**
 * The one thing a judge should read: what the world model predicted for the last generation, and what real buyers did.
 * "8.4 → 9" (predicted sales → real sales). No percent change: from a small first generation it reads as noise
 * (e.g. "↑133%"). The error per generation stays as a small trend line beside it, with plain values.
 */
export function Headline({ reports, from }: { reports: GenerationReport[]; from: string | null }) {
  const errs = [...reports].sort((a, b) => a.generation - b.generation).filter((r) => r.error != null && r.rows.some((x) => x.real_views > 0));
  const last = errs.at(-1);
  const rows = last?.rows ?? [];
  const predicted = rows.reduce((a, x) => a + x.predicted_p_buy * x.real_views, 0);
  const got = rows.reduce((a, x) => a + x.real_sales, 0);
  const views = rows.reduce((a, x) => a + x.real_views, 0);
  const p = useCountUp(last ? predicted : null);
  const g = useCountUp(last ? got : null);
  const close = last != null && Math.abs(predicted - got) <= Math.max(1, 0.2 * got);
  const W = 240, H = 56;
  const max = Math.max(0.01, ...errs.map((r) => r.error!));
  const pts = errs.map((r, i) => [errs.length > 1 ? (i / (errs.length - 1)) * W : W / 2, H - 6 - (r.error! / max) * (H - 12)] as const);
  return (
    <div className="flex flex-wrap items-end gap-x-12 gap-y-4">
      <div>
        <div className="mb-2 text-sm font-medium tracking-wide text-ink-2">
          {last ? `Generation ${last.generation}: predicted vs actual sales (test-mode orders)` : "Predicted vs actual sales (test-mode orders)"}
          {from && <span className="text-ink-3"> · {from.length > 34 ? from.slice(0, 33) + "…" : from}</span>}
        </div>
        {last ? (
          <div className="flex items-end gap-6 leading-none">
            <Num value={p} digits={1} label="predicted" tone="text-ink-2" />
            <span className="arrow-nudge pb-9 text-6xl font-light text-ink-3">→</span>
            <Num value={g} digits={0} label={`actual sales · ${views} agent-buyer visits`} tone={close ? "text-sale" : "text-ink"} />
          </div>
        ) : (
          <div className="text-4xl font-semibold tracking-tight text-ink-3">Send buyers, then run a generation.</div>
        )}
      </div>
      {pts.length > 1 && (
        <div className="mb-9 flex flex-col gap-2">
          <svg width={W} height={H} className="overflow-visible">
            <path key={pts.length} pathLength={1} className="draw" d={pts.map(([x, y], i) => `${i ? "L" : "M"}${x},${y}`).join(" ")} fill="none" stroke="var(--ink-3)" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
            <circle cx={pts.at(-1)![0]} cy={pts.at(-1)![1]} r={4.5} fill="none" stroke="var(--ink)" strokeWidth={1.5} className="svg-ping" />
            {pts.map(([x, y], i) => <circle key={i} cx={x} cy={y} r={i === pts.length - 1 ? 4.5 : 2.5} fill={i === pts.length - 1 ? "var(--ink)" : "var(--ink-3)"} />)}
          </svg>
          <div className="text-sm text-ink-3">
            model error per generation: {errs.map((r) => r.error!.toFixed(2)).join(" → ")}
          </div>
        </div>
      )}
    </div>
  );
}

function Num({ value, digits, label, tone }: { value: number | null; digits: number; label: string; tone: string }) {
  return (
    <div className="flex flex-col gap-2">
      <span className={`digits text-[112px] font-semibold tabular-nums tracking-[-0.05em] ${tone}`}>{value == null ? "–" : value.toFixed(digits)}</span>
      <span className="text-sm text-ink-3">{label}</span>
    </div>
  );
}
