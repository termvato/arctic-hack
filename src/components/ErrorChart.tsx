import type { GenerationReport } from "@/contracts";
import { Label } from "./Label";

const W = 860;
const H = 170;
const M = { l: 44, r: 44, t: 16, b: 30 };

/** World model error (measured, left axis) and twins alive (modelled, right axis) per generation. */
export function ErrorChart({ reports, twinsTotal }: { reports: GenerationReport[]; twinsTotal: number }) {
  // Only generations that real buyers saw: a generation with no views has no measured error to draw.
  const rs = [...reports].sort((a, b) => a.generation - b.generation).filter((r) => r.rows.some((x) => x.real_views > 0));
  const maxGen = Math.max(1, ...rs.map((r) => r.generation));
  const maxErr = Math.max(0.05, ...rs.map((r) => r.error ?? 0)) * 1.15;
  const maxTw = Math.max(1, twinsTotal, ...rs.map((r) => r.twins_alive));
  const x = (g: number) => M.l + (g / maxGen) * (W - M.l - M.r);
  const yE = (e: number) => H - M.b - (e / maxErr) * (H - M.t - M.b);
  const yT = (t: number) => H - M.b - (t / maxTw) * (H - M.t - M.b);
  const errPts = rs.filter((r) => r.error !== null).map((r) => [x(r.generation), yE(r.error!), r] as const);
  const twPts = rs.map((r) => [x(r.generation), yT(r.twins_alive), r] as const);
  const line = (pts: readonly (readonly [number, number, unknown])[]) => pts.map(([a, b], i) => `${i ? "L" : "M"}${a},${b}`).join(" ");
  const last = rs.at(-1);

  return (
    <div className="flex h-full min-h-0 flex-col gap-1">
      <div className="flex flex-wrap items-baseline gap-x-5 gap-y-1 text-base">
        <span>
          Model error per generation<Label kind="measured" />
        </span>
        <span className="text-sm text-ink-3">
          - - twins alive<Label kind="modelled" />
          {last && <span className="ml-1.5 text-ink-2">{last.twins_alive}</span>}
        </span>
      </div>
      {rs.length === 0 ? (
        <div className="grid flex-1 place-items-center text-ink-3">No generations yet.</div>
      ) : (
        <div className="relative min-h-0 flex-1">
        <svg viewBox={`0 0 ${W} ${H}`} className="absolute inset-0 h-full w-full" preserveAspectRatio="xMidYMid meet">
          {[0, 0.5, 1].map((f) => (
            <g key={f}>
              <line x1={M.l} x2={W - M.r} y1={yE(maxErr * f)} y2={yE(maxErr * f)} stroke="var(--hairline)" />
              <text x={M.l - 6} y={yE(maxErr * f) + 4} textAnchor="end" fill="var(--ink-2)" fontSize={11}>
                {(maxErr * f).toFixed(2)}
              </text>
              <text x={W - M.r + 6} y={yT(maxTw * f) + 4} fill="var(--ink-3)" fontSize={11}>
                {Math.round(maxTw * f)}
              </text>
            </g>
          ))}
          {rs.map((r) => (
            <text key={r.generation} x={x(r.generation)} y={H - 10} textAnchor="middle" fill="var(--ink-2)" fontSize={11}>
              gen {r.generation}
            </text>
          ))}
          <path d={line(twPts)} fill="none" stroke="var(--ink-3)" strokeWidth={1.5} strokeDasharray="5 4" />
          {/* Re-keyed on the path so the line redraws when a generation lands. */}
          <path key={line(errPts)} className="draw" pathLength={1} d={line(errPts)} fill="none" stroke="var(--ink)" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" />
          {twPts.map(([a, b, r]) => (
            <circle key={`t${r.generation}`} cx={a} cy={b} r={3.5} fill="var(--card)" stroke="var(--ink-3)">
              <title>{`gen ${r.generation}: ${r.twins_alive} twins alive (modelled)`}</title>
            </circle>
          ))}
          {errPts.map(([a, b, r]) => (
            <g key={`e${r.generation}`}>
              <circle className="pop" style={{ transformBox: "fill-box", transformOrigin: "center", animationDelay: `${200 + r.generation * 120}ms` }} cx={a} cy={b} r={5} fill="var(--ink)">
                <title>{`gen ${r.generation}: error ${r.error} (measured)`}</title>
              </circle>
              <text x={a + 8} y={b - 8} fill="var(--ink)" fontSize={13}>
                {r.error!.toFixed(3)}
              </text>
            </g>
          ))}
        </svg>
        </div>
      )}
    </div>
  );
}
