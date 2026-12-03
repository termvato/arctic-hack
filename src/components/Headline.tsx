"use client";
import type { GenerationReport } from "@/contracts";
import { calibration, gapText, type Calibration } from "@/world/calibration";
import { useCountUp } from "./useCountUp";

/**
 * The one thing a judge should read: what the market twin predicted and what real buyers did, added up over every visit
 * of this tree so far. Each generation's prediction was made before its buyers came. "75.4 → 117" (predicted sales →
 * actual sales). Beside it, the two running totals over visits: if the twin is behind, its line is visibly below.
 */
export function Headline({ reports, from }: { reports: GenerationReport[]; from: string | null }) {
  const c = calibration(reports);
  const has = c.views > 0;
  const p = useCountUp(has ? c.predicted : null);
  const g = useCountUp(has ? c.actual : null);
  const close = c.gap_se != null && Math.abs(c.gap_se) < 2;
  const W = 240, H = 56;
  const max = Math.max(1, c.predicted, c.actual);
  const xy = (views: number, sales: number) => [(views / Math.max(1, c.views)) * W, H - 4 - (sales / max) * (H - 8)] as const;
  const path = (key: "predicted" | "actual") => [xy(0, 0), ...c.points.map((q) => xy(q.views, q[key]))].map(([x, y], i) => `${i ? "L" : "M"}${x},${y}`).join(" ");
  const endP = xy(c.views, c.predicted), endA = xy(c.views, c.actual);
  return (
    <div data-tour="measure" className="flex flex-wrap items-end gap-x-12 gap-y-4">
      <div>
        <div className="mb-2 text-sm font-medium tracking-wide text-ink-2">
          Predicted vs actual sales so far (test-mode orders)
          {from && <span className="text-ink-3" title={from}> · from an earlier idea</span>}
        </div>
        {has ? (
          <div className="flex items-end gap-6 leading-none">
            <Num value={p} digits={1} label="predicted, before buyers came" tone="text-ink-2" />
            <span className="arrow-nudge pb-9 text-6xl font-light text-ink-3">→</span>
            <Num value={g} digits={0} label={`actual sales · ${c.views} agent-buyer visits`} tone={close ? "text-sale" : "text-ink"} />
          </div>
        ) : (
          <div className="text-4xl font-semibold tracking-tight text-ink-3">Send buyers, then run a generation.</div>
        )}
      </div>
      {has && (
        <div className="mb-9 flex flex-col gap-2">
          <svg width={W} height={H} className="overflow-visible">
            <path d={path("predicted")} fill="none" stroke="var(--ink-3)" strokeWidth={2} strokeDasharray="5 4" strokeLinecap="round" strokeLinejoin="round" />
            <path key={c.points.length} pathLength={1} className="draw" d={path("actual")} fill="none" stroke="var(--ink)" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
            <circle cx={endP[0]} cy={endP[1]} r={3} fill="var(--ink-3)" />
            <circle cx={endA[0]} cy={endA[1]} r={4.5} fill="var(--ink)" />
            <circle cx={endA[0]} cy={endA[1]} r={4.5} fill="none" stroke="var(--ink)" strokeWidth={1.5} className="svg-ping" />
          </svg>
          <div className="text-sm text-ink-3" title={`Sales so far over visits: solid = actual, dashed = predicted. ${gapText(c)}`}>{plainGap(c)}</div>
        </div>
      )}
    </div>
  );
}

function Num({ value, digits, label, tone }: { value: number | null; digits: number; label: string; tone: string }) {
  return (
    <div className="flex flex-col gap-2">
      <span className={`digits text-[clamp(76px,5.6vw,112px)] font-semibold tabular-nums tracking-[-0.05em] ${tone}`}>{value == null ? "–" : value.toFixed(digits)}</span>
      <span className="text-sm text-ink-3">{label}</span>
    </div>
  );
}

/** gapText without the statistics words, for the main page. */
function plainGap(c: Calibration): string {
  if (c.gap_se == null) return "";
  const gap = c.actual - c.predicted;
  if (Math.abs(c.gap_se) < 2) return "Actual matches the prediction, within noise";
  return `The twin ${gap > 0 ? "under" : "over"}-predicts by ${Math.abs(gap).toFixed(1)} sales`;
}
