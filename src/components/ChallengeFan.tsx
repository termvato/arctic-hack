"use client";
// The market twin for one product, in TwinFan's visual language (Decision.tsx): one faint line per candidate demand
// curve, the weighted average in bold white, and the buy rates Primordial has measured so far as green dots.
// A curve's brightness follows its weight, so curves that predicted badly fade out and the survivors sharpen.
import { useMemo } from "react";
import { N_CURVES, type Twin } from "./challengeLoop";

const W = 600, H = 270, L = 10, R = 12, T = 12, B = 48;
const LABEL_GAP = 46; // px in the viewBox; closer price labels go on a second row

/** Weighted q-quantile of `xs`. */
function quantile(xs: number[], w: readonly number[], q: number): number {
  const idx = xs.map((_, i) => i).sort((a, b) => xs[a] - xs[b]);
  let acc = 0;
  for (const i of idx) { acc += w[i]; if (acc >= q) return xs[i]; }
  return xs[idx[idx.length - 1]];
}

export function ChallengeFan({ twin, w, prices, n, k, pick, dropped, still }: { twin: Twin; w: readonly number[]; prices: readonly number[]; n: readonly number[]; k: readonly number[]; pick: number | null; dropped: readonly number[]; still: boolean }) {
  const { grid, mean, top } = useMemo(() => {
    const g = twin.grid;
    const m = g.map((_, j) => twin.ys.reduce((a, ys, c) => a + w[c] * ys[j], 0));
    const upper = Math.max(...g.map((_, j) => quantile(twin.ys.map((ys) => ys[j]), w, 0.95)));
    const seen = Math.max(0, ...n.map((x, i) => (x > 0 ? k[i] / x : 0)));
    return { grid: g, mean: m, top: Math.max(0.02, upper, seen * 1.25) * 1.08 };
  }, [twin, w, n, k]);
  const x0 = grid[0], x1 = grid[grid.length - 1];
  const X = (p: number) => L + ((p - x0) / (x1 - x0)) * (W - L - R);
  const Y = (p: number) => H - B - (Math.min(p, top) / top) * (H - T - B);
  const path = (ys: number[]) => ys.map((y, i) => `${i ? "L" : "M"}${X(grid[i]).toFixed(1)} ${Y(y).toFixed(1)}`).join(" ");
  const step = top > 0.2 ? 0.1 : top > 0.1 ? 0.05 : top > 0.04 ? 0.02 : 0.01;
  const ticks = Array.from({ length: Math.floor(top / step) }, (_, i) => (i + 1) * step);
  const rows: number[] = [];
  prices.map((p, i) => i).sort((a, b) => prices[a] - prices[b]).forEach((i, j, order) => {
    rows[i] = j > 0 && rows[order[j - 1]] === 0 && X(prices[i]) - X(prices[order[j - 1]]) < LABEL_GAP ? 1 : 0;
  });
  const fade = still ? undefined : { transition: "opacity 700ms ease, stroke-width 700ms ease" };
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full overflow-visible" role="img" aria-label="Market twin: candidate demand curves against the buy rates measured so far">
      <defs>
        <clipPath id="cfan-clip"><rect x={0} y={T} width={W} height={H - T - B} /></clipPath>
        <radialGradient id="cfan-glow" cx="0.5" cy="0.62" r="0.55"><stop offset="0" stopColor="var(--accent)" stopOpacity="0.1" /><stop offset="1" stopColor="var(--accent)" stopOpacity="0" /></radialGradient>
      </defs>
      <rect width={W} height={H} fill="url(#cfan-glow)" />
      {ticks.map((t) => <line key={t} x1={0} x2={W} y1={Y(t)} y2={Y(t)} stroke="var(--hairline)" className="fan-line" />)}
      {prices.map((p, i) => <line key={p} x1={X(p)} x2={X(p)} y1={T} y2={H - B} stroke={i === pick ? "#ff9f0a" : "#3a3a40"} strokeDasharray="3 5" opacity={dropped[i] ? 0.35 : 1} />)}
      <g clipPath="url(#cfan-clip)">
        {twin.ys.map((ys, c) => {
          const s = Math.sqrt(w[c] * N_CURVES);
          return <path key={c} d={path(ys)} fill="none" stroke="var(--accent)" strokeWidth={Math.min(2.5, 1 + 0.25 * s)} opacity={Math.min(0.85, 0.15 * s)} className="fan-line" style={fade} />;
        })}
        <path d={path(mean)} fill="none" stroke="var(--ink)" strokeWidth="3.5" strokeLinecap="round" className="fan-line" />
      </g>
      {ticks.map((t) => <text key={t} x={L + 2} y={Y(t) - 5} fill="var(--ink-3)" fontSize="15" className="fan-line">{Math.round(100 * t)}%</text>)}
      <text x={L + 2} y={Y(0) - 6} fill="var(--ink-3)" fontSize="15">0% buy rate</text>
      {prices.map((p, i) => <text key={p} x={X(p)} y={H - 26 + 20 * rows[i]} fill={i === pick ? "#ff9f0a" : "var(--ink-2)"} fontSize="15" textAnchor="middle" opacity={dropped[i] ? 0.4 : 1}>${Math.round(p)}</text>)}
      {prices.map((p, i) => n[i] > 0 && (
        <circle key={p} cx={X(p)} cy={Y(k[i] / n[i])} r={Math.min(13, 4 + Math.sqrt(n[i]) / 3)} fill="var(--sale)" fillOpacity={dropped[i] ? 0.4 : 0.9} stroke="#0b0b0d" strokeWidth="1.5" style={still ? undefined : { transition: "cy 500ms ease, r 500ms ease" }} />
      ))}
    </svg>
  );
}
