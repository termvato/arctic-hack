"use client";
// "Can you beat it?": the judge picks ONE launch price band; then 2,000 visits are simulated for the judge's price and
// for Primordial, at the real conversion rate for products at that price (REES46 store data, src/components/priceBands.ts).
// Primordial starts knowing nothing: it only sees the simulated sales as they come in. The judge can win.
import { useEffect, useMemo, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import { PRICE_BANDS } from "./priceBands";
import { useCountUp } from "./useCountUp";
import { Label } from "./Label";

const ROUNDS = 20, VISITS = 100, RUNS = 200;
const M0 = 0.0286, K0 = 80; // the same prior as the tested launch rule (scripts/policy-test-rees46.py)
const ORANGE = "#ff9f0a";

type Band = (typeof PRICE_BANDS.categories)[number]["bands"][number];
const bandLabel = (b: Band) => (b.hi >= 9999 ? `$${b.lo}+` : `$${b.lo}–${b.hi}`);
const perVisit = (b: Band) => (b.price * b.k) / b.n;
const usd = (v: number) => `$${Math.round(v).toLocaleString("en-US")}`;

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
function simulate(bands: Band[], pick: number): Sim {
  const m = bands.length;
  const rate = bands.map((b) => b.k / b.n), price = bands.map((b) => b.price);
  const you = new Array(ROUNDS).fill(0), prim = new Array(ROUNDS).fill(0);
  const finalVisits = new Array(m).fill(0);
  for (let run = 0; run < RUNS; run++) {
    const r = rng(1000 + run);
    // The judge: every visit sees their price.
    let rev = 0;
    for (let t = 0; t < ROUNDS; t++) {
      for (let j = 0; j < VISITS; j++) if (r() < rate[pick]) rev += price[pick];
      you[t] += rev / RUNS;
    }
    // Primordial: each round, 100 Thompson draws; each draw gives one visit to the price that looks best in it.
    const n = new Array(m).fill(0), k = new Array(m).fill(0);
    rev = 0;
    for (let t = 0; t < ROUNDS; t++) {
      const visits = new Array(m).fill(0);
      for (let d = 0; d < VISITS; d++) {
        let b = 0, bR = -1;
        for (let i = 0; i < m; i++) { const R = price[i] * beta(M0 * K0 + k[i], (1 - M0) * K0 + n[i] - k[i], r); if (R > bR) { bR = R; b = i; } }
        visits[b]++;
      }
      for (let i = 0; i < m; i++) {
        for (let j = 0; j < visits[i]; j++) if (r() < rate[i]) { k[i]++; rev += price[i]; }
        n[i] += visits[i];
        if (t === ROUNDS - 1) finalVisits[i] += visits[i];
      }
      prim[t] += rev / RUNS;
    }
  }
  const top = Math.max(...bands.map(perVisit));
  return { you, prim, best: Array.from({ length: ROUNDS }, (_, t) => top * VISITS * (t + 1)), primPick: finalVisits.indexOf(Math.max(...finalVisits)) };
}

function BandBar({ band, i, done, best, mine, prim, maxRpv, disabled, onPick }: {
  band: Band; i: number; done: boolean; best: boolean; mine: boolean; prim: boolean; maxRpv: number; disabled: boolean; onPick: () => void;
}) {
  const reduce = useReducedMotion();
  const rpv = perVisit(band);
  const shownRpv = useCountUp(done ? rpv : null, 0.8);
  const fill = best ? "var(--sale)" : mine ? ORANGE : "#3a3a40";
  const height = done ? 10 + 150 * (rpv / maxRpv) : 0;
  return (
    <button type="button" disabled={disabled} onClick={onPick} aria-pressed={mine}
      className={`flex min-w-[5.5rem] flex-1 flex-col items-stretch justify-end rounded-2xl border p-2 text-center transition-colors ${mine ? "border-[#ff9f0a] bg-[#ff9f0a14]" : "border-hairline enabled:hover:border-[#3a3a40]"} ${done && prim ? "ring-2 ring-accent" : ""}`}>
      <div className="h-10 whitespace-nowrap text-[11px] leading-tight tabular-nums sm:text-xs">
        {done && (
          <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={reduce ? { duration: 0 } : { delay: 0.25 + i * 0.07, duration: 0.3 }}>
            <div className={best ? "font-semibold text-sale" : mine ? "font-semibold text-[#ff9f0a]" : "text-ink-2"}>${(shownRpv ?? 0).toFixed(2)} a visit</div>
            <div className="text-ink-3">{((100 * band.k) / band.n).toFixed(1)}% buy</div>
          </motion.div>
        )}
      </div>
      <motion.div className="mx-auto w-full max-w-12 rounded-md" style={{ background: fill, originY: 1 }}
        initial={false} animate={{ height }}
        transition={reduce ? { duration: 0 } : { type: "spring", bounce: 0.4, duration: 0.7, delay: done ? i * 0.07 : 0 }} />
      <div className={`mt-2 whitespace-nowrap text-xs font-semibold tabular-nums sm:text-sm ${mine ? "text-[#ff9f0a]" : ""}`}>{bandLabel(band)}</div>
    </button>
  );
}

export function Challenge() {
  const cats = PRICE_BANDS.categories;
  const [cat, setCat] = useState(() => Math.max(0, cats.findIndex((c) => c.category === "headphones")));
  const [pick, setPick] = useState<number | null>(null);
  const [sim, setSim] = useState<Sim | null>(null);
  const [t, setT] = useState(0);
  const [busy, setBusy] = useState(false);
  const C = cats[cat], bands = C.bands;
  useEffect(() => {
    if (!sim) return;
    let raf = 0;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
      raf = requestAnimationFrame(() => setT(1));
      return () => cancelAnimationFrame(raf);
    }
    const start = performance.now();
    const tick = (now: number) => { const p = Math.max(0, Math.min(1, (now - start) / 6000)); setT(p); if (p < 1) raf = requestAnimationFrame(tick); };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [sim]);
  const done = sim !== null && t >= 1;
  const reset = () => { setSim(null); setPick(null); setT(0); };
  const run = () => {
    if (pick === null) return;
    setBusy(true);
    setTimeout(() => { setSim(simulate(bands, pick)); setBusy(false); }, 30);
  };
  const bestIdx = useMemo(() => bands.reduce((b, x, i, a) => (perVisit(x) > perVisit(a[b]) ? i : b), 0), [bands]);
  const maxRpv = perVisit(bands[bestIdx]);

  const W = 1000, H = 300, L = 8, R = 290, T = 14, B = 30;
  const at = (arr: number[], f: number) => { const pos = f * ROUNDS, i = Math.min(ROUNDS, Math.floor(pos)); const a = i === 0 ? 0 : arr[i - 1], b = arr[Math.min(ROUNDS - 1, i)]; return a + (b - a) * (pos - i); };
  const max = sim ? Math.max(sim.best[ROUNDS - 1], 1) : 1;
  const x = (i: number) => L + (i / ROUNDS) * (W - L - R), y = (v: number) => H - B - (v / max) * (H - T - B);
  const lines = sim ? [
    { key: "best", label: "Perfect hindsight", arr: sim.best, color: "var(--ink-3)", w: 1.5, dash: "5 6" },
    { key: "you", label: "Your price", arr: sim.you, color: ORANGE, w: 2.5, dash: undefined },
    { key: "prim", label: "Primordial", arr: sim.prim, color: "var(--accent)", w: 3.5, dash: undefined },
  ] : [];
  const ends = lines.map((l) => ({ l, v: at(l.arr, t), yy: y(at(l.arr, t)) })).sort((a, b) => a.yy - b.yy);
  for (let i = 1; i < ends.length; i++) if (ends[i].yy - ends[i - 1].yy < 30) ends[i].yy = ends[i - 1].yy + 30;
  const youEnd = sim ? sim.you[ROUNDS - 1] : 0, primEnd = sim ? sim.prim[ROUNDS - 1] : 0;
  const shownYou = useCountUp(done ? youEnd : null, 0.8) ?? 0, shownPrim = useCountUp(done ? primEnd : null, 0.8) ?? 0;

  return (
    <div className="mx-auto max-w-5xl">
      <div className="mb-4 flex flex-wrap gap-2">
        {cats.map((c, i) => (
          <button key={c.category} type="button" disabled={busy} onClick={() => { setCat(i); reset(); }}
            className={`rounded-full border px-4 py-1.5 text-sm capitalize ${i === cat ? "border-ink bg-ink font-semibold text-ground" : "border-hairline text-ink-2 hover:border-[#3a3a40]"}`}>
            {c.category}
          </button>
        ))}
      </div>
      <div className="mb-1 text-2xl font-semibold tracking-tight">Can you beat it? Pick the price you would launch at.</div>
      <div className="mb-5 text-ink-2">
        These price bands come from {C.products.toLocaleString("en-US")} {C.category} in one online store ({PRICE_BANDS.source}), viewed in {C.sessions.toLocaleString("en-US")} sessions.<Label kind="cited" />
      </div>
      <div role="group" aria-label="Price bands" tabIndex={0} className="-m-1 flex items-end gap-2 overflow-x-auto p-1 focus-visible:outline-2 focus-visible:outline-accent">
        {bands.map((b, i) => (
          <BandBar key={`${C.category}-${b.lo}`} band={b} i={i} done={done} best={i === bestIdx} mine={i === pick} prim={sim?.primPick === i}
            maxRpv={maxRpv} disabled={sim !== null || busy} onPick={() => setPick(i)} />
        ))}
      </div>
      {done && <div className="mt-2 text-sm text-ink-3">Real revenue per visit for each price band.<Label kind="measured" /> Green: the best price. Orange: yours. Blue ring: where Primordial sent most visits in the last round.</div>}
      <div className="mt-5 flex flex-wrap items-center gap-4">
        <button type="button" disabled={pick === null || sim !== null || busy} onClick={run} className="rounded-full bg-ink px-6 py-2.5 font-semibold text-ground disabled:opacity-30">
          {pick === null ? "Pick a price" : busy ? "Simulating…" : "Run 2,000 visits"}
        </button>
        {sim && <button type="button" onClick={reset} className="rounded-full border border-hairline px-5 py-2.5 text-ink-2">Try again</button>}
        {done && (
          <span className="text-lg tabular-nums">
            {primEnd >= youEnd
              ? <>Primordial earned <span className="font-semibold text-accent">{usd(shownPrim)}</span> against your {usd(shownYou)}: {(primEnd / youEnd).toFixed(1)}× the revenue.</>
              : <>You won: <span className="font-semibold text-[#ff9f0a]">{usd(shownYou)}</span> against {usd(shownPrim)}. Primordial got {Math.round((100 * primEnd) / youEnd)}% of that starting from nothing.</>}
            <Label kind="modelled" />
          </span>
        )}
      </div>
      {sim && (
        <div className="mt-5 rounded-2xl border border-hairline p-5">
          <svg viewBox={`0 0 ${W} ${H}`} className="w-full" style={{ height: H }}>
            <line x1={L} y1={H - B} x2={W - R} y2={H - B} stroke="var(--hairline)" />
            {[500, 1000, 1500, 2000].map((v) => <text key={v} x={x(v / VISITS)} y={H - 8} fill="var(--ink-3)" fontSize="13" textAnchor="middle">{v.toLocaleString("en-US")} visits</text>)}
            {lines.map((l) => {
              const upto = t * ROUNDS;
              const pts = [[x(0), y(0)], ...l.arr.map((v, i) => [x(i + 1), y(v)]).filter((_, i) => i + 1 <= upto), [x(upto), y(at(l.arr, t))]];
              return <polyline key={l.key} points={pts.map((p) => p.join(",")).join(" ")} fill="none" stroke={l.color} strokeWidth={l.w} strokeDasharray={l.dash} strokeLinecap="round" strokeLinejoin="round" />;
            })}
            {ends.map(({ l, v, yy }) => (
              <g key={l.key}>
                <circle cx={x(t * ROUNDS)} cy={y(v)} r={l.key === "prim" ? 6 : 4} fill={l.color} className={l.key === "prim" ? "glow" : ""} />
                <text x={x(t * ROUNDS) + 14} y={yy + 5} fill={l.color} fontSize={l.key === "prim" ? 17 : 14} fontWeight={l.key === "prim" ? 700 : 400}>{usd(v)} {l.label}</text>
              </g>
            ))}
          </svg>
          <div className="mt-1 text-sm text-ink-3">
            We simulate 2,000 visits at the real conversion rate for products at that price, averaged over {RUNS} runs. Your price gets every visit. Primordial starts knowing nothing and, every 100 visits, splits the next 100 by how likely each price is to be the best so far.
          </div>
        </div>
      )}
    </div>
  );
}
