"use client";
// The proof, alive: revenue earned as simulated visits (at real conversion rates) are spent, one line per launch rule. The lines race from 0 to
// 2,000 visits, hold, and run again. Numbers count with the lines. Data: src/components/raceData.ts (measured).
import { useEffect, useState } from "react";
import { MEASURED, META, RACE } from "./raceData";

const OURS = "thompson_pooled_sharp";
const RULES = [
  { key: "oracle", label: "Perfect hindsight", color: "var(--ink-3)", dash: "5 6", w: 1.5 },
  { key: "random", label: "Pick 5, no testing", color: "var(--death)", dash: undefined, w: 2 },
  { key: "spend_kill", label: "Spend-based kill rule", color: "#bf5af2", dash: undefined, w: 2 },
  { key: "ab", label: "A/B test, tuned in hindsight", color: "#ff9f0a", dash: undefined, w: 2.5 },
  { key: OURS, label: "Primordial's launch rule", color: "var(--accent)", dash: undefined, w: 3.5 },
] as const;
const RUN = 5000, HOLD = 5000;

export function RaceChart({ height = 300, compact = false }: { height?: number; compact?: boolean }) {
  const [t, setT] = useState(1); // 0..1 progress along the visits axis; starts complete for reduced motion and first paint
  useEffect(() => {
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    let raf = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const p = ((now - start) % (RUN + HOLD)) / RUN;
      setT(Math.max(0, Math.min(1, p)));
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);
  const W = 1000, H = height, L = 8, R = compact ? 300 : 330, T = 12, B = 30;
  const n = RACE.oracle.length, max = RACE.oracle[n - 1];
  const x = (i: number) => L + (i / n) * (W - L - R);
  const y = (v: number) => H - B - (v / max) * (H - T - B);
  const at = (arr: number[], f: number) => { const pos = f * n; const i = Math.floor(pos); const a = i === 0 ? 0 : arr[i - 1]; const b = arr[Math.min(n - 1, i)]; return a + (b - a) * (pos - i); };
  const upto = t * n;
  const ends = RULES.map((r) => ({ r, v: at(RACE[r.key], t), yy: y(at(RACE[r.key], t)) }));
  // Keep end labels from overlapping: push apart from the top down.
  const lab = [...ends].sort((a, b) => a.yy - b.yy);
  for (let i = 1; i < lab.length; i++) if (lab[i].yy - lab[i - 1].yy < 34) lab[i].yy = lab[i - 1].yy + 34;
  const visits = Math.round(t * n * 100);
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="mb-1 flex items-baseline gap-3">
        <span className="text-4xl font-semibold tabular-nums tracking-tight">${Math.round(RACE[OURS][n - 1]).toLocaleString("en-US")}</span>
        <span className="text-ink-2">average revenue, cosmetics shop Oct 2019 · tuned A/B test ${Math.round(RACE.ab[n - 1]).toLocaleString("en-US")} · final pick truly top 3 in {MEASURED[OURS].top3[0]}% of runs (A/B test {MEASURED.ab.top3[0]}%) · <span className="tabular-nums">{visits.toLocaleString()}</span> visits</span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" style={{ height }}>
        <line x1={L} y1={H - B} x2={W - R} y2={H - B} stroke="var(--hairline)" />
        {[500, 1000, 1500, 2000].map((v) => <text key={v} x={x(v / 100)} y={H - 8} fill="var(--ink-3)" fontSize={compact ? 17 : 13} textAnchor="middle">{v.toLocaleString()} visits</text>)}
        {ends.map(({ r }) => {
          const arr = RACE[r.key];
          const pts = [[x(0), y(0)], ...arr.map((v, i) => [x(i + 1), y(v)]).filter((_, i) => i + 1 <= upto), [x(upto), y(at(arr, t))]];
          return <polyline key={r.key} points={pts.map((p) => p.join(",")).join(" ")} fill="none" stroke={r.color} strokeWidth={r.w} strokeDasharray={r.dash} strokeLinecap="round" strokeLinejoin="round" />;
        })}
        {ends.map(({ r, v }) => <circle key={r.key} cx={x(upto)} cy={y(v)} r={r.key === OURS ? 6 : 3.5} fill={r.color} className={r.key === OURS ? "glow" : ""} />)}
        {lab.map(({ r, v, yy }) => (
          <text key={r.key} x={x(upto) + 14} y={yy + 5} fill={r.key === "oracle" ? "var(--ink-3)" : r.color} fontSize={(r.key === OURS ? 17 : 14) * (compact ? 1.35 : 1)} fontWeight={r.key === OURS ? 700 : 400}>
            <tspan className="tabular-nums">${Math.round(v)}</tspan> {compact ? r.label.split(",")[0] : r.label}
          </text>
        ))}
      </svg>
      <div className="mt-1 text-sm text-ink-3">Simulated visits at each real product&apos;s real conversion rate · 1.6M recorded shop sessions (REES46) · {META.trials.toLocaleString()} trials · measured</div>
    </div>
  );
}
