import type { GenerationReport } from "@/contracts";
import { calibration, gapText } from "@/world/calibration";
import { Label } from "./Label";

const W = 860;
const H = 170;
const M = { l: 44, r: 44, t: 16, b: 30 };

/**
 * Predicted vs actual sales so far (measured, left axis) over buyer visits, and twins alive (modelled, right axis).
 * Both sales lines are running totals; each generation's prediction was made before its buyers came.
 */
export function ErrorChart({ reports, twinsTotal }: { reports: GenerationReport[]; twinsTotal: number }) {
  const c = calibration(reports);
  const alive = new Map(reports.map((r) => [r.generation, r.twins_alive]));
  const pts = c.points.map((q) => ({ ...q, twins: alive.get(q.generation) ?? 0 }));
  const maxViews = Math.max(1, c.views);
  const maxSales = Math.max(1, c.predicted, c.actual) * 1.15;
  const maxTw = Math.max(1, twinsTotal, ...pts.map((q) => q.twins));
  const x = (v: number) => M.l + (v / maxViews) * (W - M.l - M.r);
  const yS = (s: number) => H - M.b - (s / maxSales) * (H - M.t - M.b);
  const yT = (t: number) => H - M.b - (t / maxTw) * (H - M.t - M.b);
  const line = (xy: (readonly [number, number])[]) => xy.map(([a, b], i) => `${i ? "L" : "M"}${a},${b}`).join(" ");
  const predLine = line([[x(0), yS(0)], ...pts.map((q) => [x(q.views), yS(q.predicted)] as const)]);
  const actLine = line([[x(0), yS(0)], ...pts.map((q) => [x(q.views), yS(q.actual)] as const)]);
  const twLine = line(pts.map((q) => [x(q.views), yT(q.twins)] as const));
  const last = pts.at(-1);
  const labelEvery = Math.ceil(pts.length / 8);

  return (
    <div className="flex h-full min-h-0 flex-col gap-1">
      <div className="flex flex-wrap items-baseline gap-x-5 gap-y-1 text-base">
        <span>
          Predicted vs actual sales so far (test-mode orders)<Label kind="measured" />
        </span>
        <span className="text-sm text-ink-3">
          — actual · — predicted (grey) · - - twins alive<Label kind="modelled" />
          {last && <span className="ml-1.5 text-ink-2">{last.twins}</span>}
        </span>
      </div>
      {last && (
        <div className="text-sm text-ink-2">
          {c.predicted.toFixed(1)} predicted, {c.actual} actual over {c.views} visits: {gapText(c)}
        </div>
      )}
      {!last ? (
        <div className="grid flex-1 place-items-center text-ink-3">No generations yet.</div>
      ) : (
        <div className="relative min-h-0 flex-1">
        <svg viewBox={`0 0 ${W} ${H}`} className="absolute inset-0 h-full w-full" preserveAspectRatio="xMidYMid meet">
          {[0, 0.5, 1].map((f) => (
            <g key={f}>
              <line x1={M.l} x2={W - M.r} y1={yS(maxSales * f)} y2={yS(maxSales * f)} stroke="var(--hairline)" />
              <text x={M.l - 6} y={yS(maxSales * f) + 4} textAnchor="end" fill="var(--ink-2)" fontSize={11}>
                {Math.round(maxSales * f)}
              </text>
              <text x={W - M.r + 6} y={yT(maxTw * f) + 4} fill="var(--ink-3)" fontSize={11}>
                {Math.round(maxTw * f)}
              </text>
            </g>
          ))}
          {pts.map((q, i) => (i % labelEvery === 0 || i === pts.length - 1) && (
            <text key={q.generation} x={x(q.views)} y={H - 10} textAnchor="middle" fill="var(--ink-2)" fontSize={11}>
              {q.views}
            </text>
          ))}
          <text x={M.l - 6} y={H - 10} textAnchor="end" fill="var(--ink-3)" fontSize={11}>visits</text>
          <path d={twLine} fill="none" stroke="var(--ink-3)" strokeWidth={1.5} strokeDasharray="5 4" />
          <path d={predLine} fill="none" stroke="var(--ink-3)" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" />
          {/* Re-keyed on the path so the line redraws when a generation lands. */}
          <path key={actLine} className="draw" pathLength={1} d={actLine} fill="none" stroke="var(--ink)" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" />
          {pts.map((q) => (
            <g key={q.generation}>
              <circle cx={x(q.views)} cy={yT(q.twins)} r={3} fill="var(--card)" stroke="var(--ink-3)">
                <title>{`gen ${q.generation}: ${q.twins} twins alive (modelled)`}</title>
              </circle>
              <circle cx={x(q.views)} cy={yS(q.predicted)} r={3.5} fill="var(--ink-3)">
                <title>{`after gen ${q.generation}: ${q.predicted.toFixed(1)} sales predicted over ${q.views} visits (modelled)`}</title>
              </circle>
              <circle className="pop" style={{ transformBox: "fill-box", transformOrigin: "center", animationDelay: `${200 + q.generation * 120}ms` }} cx={x(q.views)} cy={yS(q.actual)} r={4.5} fill="var(--ink)">
                <title>{`after gen ${q.generation}: ${q.actual} actual sales over ${q.views} visits (measured)`}</title>
              </circle>
            </g>
          ))}
          <text x={x(last.views) - 8} textAnchor="end" y={yS(last.actual) + (last.actual >= last.predicted ? -8 : 16)} fill="var(--ink)" fontSize={13}>{last.actual}</text>
          <text x={x(last.views) - 8} textAnchor="end" y={yS(last.predicted) + (last.actual >= last.predicted ? 16 : -8)} fill="var(--ink-3)" fontSize={13}>{last.predicted.toFixed(1)}</text>
        </svg>
        </div>
      )}
    </div>
  );
}
