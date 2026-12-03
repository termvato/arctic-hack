"use client";
// "Beat Primordial": the judge picks which real products to launch; then 2,000 visits are simulated
// for the judge's picks and for Primordial, at each product's REAL conversion rate (REES46 store data).
// Primordial never sees the names or the rates: it only sees the sales as they come in. The judge can win.
import { useEffect, useMemo, useState } from "react";
import { CHALLENGE } from "./challengeData";

const ROUNDS = 20, VISITS = 100, RUNS = 200, PICKS = 3;
const M0 = 0.0286, K0 = 80; // the same prior as the tested launch rule (scripts/policy-test-rees46.py)

function rng(seed: number) { let s = seed >>> 0 || 1; return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296); }
function gamma(a: number, r: () => number): number {
  if (a < 1) return gamma(a + 1, r) * Math.pow(r() || 1e-9, 1 / a);
  const d = a - 1 / 3, c = 1 / Math.sqrt(9 * d);
  for (;;) {
    let x = 0, v = 0;
    do { x = Math.sqrt(-2 * Math.log(r() || 1e-9)) * Math.cos(2 * Math.PI * r()); v = 1 + c * x; } while (v <= 0);
    v = v * v * v;
    if (Math.log(r() || 1e-9) < 0.5 * x * x + d - d * v + d * Math.log(v)) return d * v;
  }
}
const beta = (a: number, b: number, r: () => number) => { const x = gamma(a, r); return x / (x + gamma(b, r)); };

type Sim = { you: number[]; prim: number[]; best: number[]; primPick: number };
function simulate(picks: number[]): Sim {
  const P = CHALLENGE.products, m = P.length;
  const rate = P.map((p) => p.k / p.n), price = P.map((p) => p.price);
  const you = new Array(ROUNDS).fill(0), prim = new Array(ROUNDS).fill(0);
  const finals = new Array(m).fill(0);
  for (let run = 0; run < RUNS; run++) {
    const r = rng(1000 + run);
    // The judge: visits split evenly over their picks, never changed.
    let rev = 0;
    for (let t = 0; t < ROUNDS; t++) {
      for (let j = 0; j < VISITS; j++) { const i = picks[j % picks.length]; if (r() < rate[i]) rev += price[i]; }
      you[t] += rev / RUNS;
    }
    // Primordial: each round, Thompson draws decide what is live (fewest covering 90% of P(best), 2 to 5).
    const n = new Array(m).fill(0), k = new Array(m).fill(0);
    rev = 0;
    for (let t = 0; t < ROUNDS; t++) {
      const wins = new Array(m).fill(0);
      for (let d = 0; d < 150; d++) {
        let b = 0, bR = -1;
        for (let i = 0; i < m; i++) { const R = price[i] * beta(M0 * K0 + k[i], (1 - M0) * K0 + n[i] - k[i], r); if (R > bR) { bR = R; b = i; } }
        wins[b]++;
      }
      const order = wins.map((_, i) => i).sort((a, b) => wins[b] - wins[a]);
      let acc = 0, c = 0;
      while (acc < 0.9 * 150 && c < m) acc += wins[order[c++]];
      const live = order.slice(0, Math.max(2, Math.min(5, c)));
      for (let j = 0; j < VISITS; j++) { const i = live[j % live.length]; n[i]++; if (r() < rate[i]) { k[i]++; rev += price[i]; } }
      prim[t] += rev / RUNS;
      if (t === ROUNDS - 1) finals[order[0]]++;
    }
  }
  const top = Math.max(...rate.map((x, i) => x * price[i]));
  return { you, prim, best: Array.from({ length: ROUNDS }, (_, t) => top * VISITS * (t + 1)), primPick: finals.indexOf(Math.max(...finals)) };
}

export function Challenge() {
  const [picks, setPicks] = useState<number[]>([]);
  const [sim, setSim] = useState<Sim | null>(null);
  const [t, setT] = useState(0);
  useEffect(() => {
    if (!sim) return;
    let raf = 0; const start = performance.now();
    const tick = (now: number) => { const p = Math.max(0, Math.min(1, (now - start) / 6000)); setT(p); if (p < 1) raf = requestAnimationFrame(tick); };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [sim]);
  const done = sim !== null && t >= 1;
  const toggle = (i: number) => { if (sim) return; setPicks((p) => (p.includes(i) ? p.filter((x) => x !== i) : p.length < PICKS ? [...p, i] : p)); };
  const bestIdx = useMemo(() => CHALLENGE.products.reduce((b, p, i, a) => ((p.k / p.n) * p.price > (a[b].k / a[b].n) * a[b].price ? i : b), 0), []);

  const W = 1000, H = 300, L = 8, R = 270, T = 14, B = 30;
  const at = (arr: number[], f: number) => { const pos = f * ROUNDS, i = Math.min(ROUNDS, Math.floor(pos)); const a = i === 0 ? 0 : arr[i - 1], b = arr[Math.min(ROUNDS - 1, i)]; return a + (b - a) * (pos - i); };
  const max = sim ? Math.max(sim.best[ROUNDS - 1], 1) : 1;
  const x = (i: number) => L + (i / ROUNDS) * (W - L - R), y = (v: number) => H - B - (v / max) * (H - T - B);
  const lines = sim ? [
    { key: "best", label: "Perfect hindsight", arr: sim.best, color: "var(--ink-3)", w: 1.5, dash: "5 6" },
    { key: "you", label: "Your picks", arr: sim.you, color: "#ff9f0a", w: 2.5, dash: undefined },
    { key: "prim", label: "Primordial", arr: sim.prim, color: "var(--accent)", w: 3.5, dash: undefined },
  ] : [];
  const ends = lines.map((l) => ({ l, v: at(l.arr, t), yy: y(at(l.arr, t)) })).sort((a, b) => a.yy - b.yy);
  for (let i = 1; i < ends.length; i++) if (ends[i].yy - ends[i - 1].yy < 30) ends[i].yy = ends[i - 1].yy + 30;
  const youEnd = sim ? sim.you[ROUNDS - 1] : 0, primEnd = sim ? sim.prim[ROUNDS - 1] : 0;

  return (
    <div className="mx-auto max-w-5xl">
      <div className="mb-1 text-2xl font-semibold tracking-tight">Can you beat it? Pick the {PICKS} {CHALLENGE.category} you would launch.</div>
      <div className="mb-5 text-ink-2">These are {CHALLENGE.products.length} real products from a real online store ({CHALLENGE.source}). We then simulate the same 2,000 visits for your picks and for Primordial&apos;s launch rule, each visit buying at that product&apos;s real conversion rate. Primordial never sees the names or the rates, only the sales as they arrive.</div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {CHALLENGE.products.map((p, i) => {
          const on = picks.includes(i);
          return (
            <button key={p.id} type="button" onClick={() => toggle(i)} className={`rounded-2xl border p-4 text-left transition-colors ${on ? "border-[#ff9f0a] bg-[#ff9f0a14]" : "border-hairline hover:border-[#3a3a40]"} ${done && i === sim!.primPick ? "ring-2 ring-accent" : ""}`}>
              <div className="flex items-baseline justify-between gap-2">
                <span className="truncate font-semibold capitalize">{p.brand || "no brand"}</span>
                <span className="text-lg font-semibold tabular-nums">${p.price.toFixed(0)}</span>
              </div>
              <div className="truncate text-sm text-ink-3">{p.kind}</div>
              <div className="mt-2 h-5 text-sm">
                {done ? <span className={i === bestIdx ? "font-semibold text-sale" : "text-ink-2"}>{((100 * p.k) / p.n).toFixed(1)}% bought · ${((p.k / p.n) * p.price).toFixed(2)} a visit{i === bestIdx ? " · best" : ""}</span> : on ? <span className="text-[#ff9f0a]">your pick</span> : null}
              </div>
            </button>
          );
        })}
      </div>
      <div className="mt-5 flex items-center gap-4">
        <button type="button" disabled={picks.length !== PICKS || sim !== null} onClick={() => setSim(simulate(picks))} className="rounded-full bg-ink px-6 py-2.5 font-semibold text-ground disabled:opacity-30">
          {picks.length === PICKS ? "Run 2,000 visits" : `Pick ${PICKS - picks.length} more`}
        </button>
        {sim && <button type="button" onClick={() => { setSim(null); setPicks([]); setT(0); }} className="rounded-full border border-hairline px-5 py-2.5 text-ink-2">Try again</button>}
        {done && (
          <span className="text-lg">
            {primEnd >= youEnd
              ? <>Primordial earned <span className="font-semibold text-accent">{(primEnd / Math.max(1, youEnd)).toFixed(1)}×</span> your picks (${Math.round(primEnd)} against ${Math.round(youEnd)}).</>
              : <>You won: <span className="font-semibold text-[#ff9f0a]">${Math.round(youEnd)}</span> against ${Math.round(primEnd)}. Good instinct. Primordial got {Math.round((100 * primEnd) / youEnd)}% of that without knowing a single product name.</>}
          </span>
        )}
      </div>
      {sim && (
        <div className="mt-5 rounded-2xl border border-hairline p-5">
          <svg viewBox={`0 0 ${W} ${H}`} className="w-full" style={{ height: H }}>
            <line x1={L} y1={H - B} x2={W - R} y2={H - B} stroke="var(--hairline)" />
            {[500, 1000, 1500, 2000].map((v) => <text key={v} x={x(v / VISITS)} y={H - 8} fill="var(--ink-3)" fontSize="13" textAnchor="middle">{v.toLocaleString()} visits</text>)}
            {lines.map((l) => {
              const upto = t * ROUNDS;
              const pts = [[x(0), y(0)], ...l.arr.map((v, i) => [x(i + 1), y(v)]).filter((_, i) => i + 1 <= upto), [x(upto), y(at(l.arr, t))]];
              return <polyline key={l.key} points={pts.map((p) => p.join(",")).join(" ")} fill="none" stroke={l.color} strokeWidth={l.w} strokeDasharray={l.dash} strokeLinecap="round" strokeLinejoin="round" />;
            })}
            {ends.map(({ l, v, yy }) => (
              <g key={l.key}>
                <circle cx={x(t * ROUNDS)} cy={y(v)} r={l.key === "prim" ? 6 : 4} fill={l.color} className={l.key === "prim" ? "glow" : ""} />
                <text x={x(t * ROUNDS) + 14} y={yy + 5} fill={l.color} fontSize={l.key === "prim" ? 17 : 14} fontWeight={l.key === "prim" ? 700 : 400}>${Math.round(v)} {l.label}</text>
              </g>
            ))}
          </svg>
          <div className="mt-1 text-sm text-ink-3">Average of {RUNS} simulations of 2,000 visits at real conversion rates. {done ? "The card with the blue ring is the product Primordial ended on." : ""}</div>
        </div>
      )}
    </div>
  );
}
