"use client";
// "Can you beat it?": one product, the five prices the store charged it at (REES46, sameItem.ts).
// The judge picks one price and keeps it. Primordial's rule (Thompson sampling on revenue per visit) starts
// knowing nothing and learns from simulated sales. Visits are drawn at the recorded buy rate (k/n) of each price.
import { useEffect, useState } from "react";
import { SAME_ITEM } from "./sameItem";

export type Level = { price: number; n: number; k: number };
export type Race = { you: number[]; prim: number[]; best: number[]; bestIdx: number; primVisits: number[] };

const ITEMS = SAME_ITEM.items.filter((it) => it.id !== "1307310");
const DEFAULT_ID = "1005157";
export const VISITS = 2000;
const STEP = 20;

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

export const perVisit = (l: Level) => (l.price * l.k) / l.n;

/** One seeded race over `visits` simulated visits. Cumulative revenue is sampled every STEP visits.
 *  Each visit draws one number u; at price i it buys when u < k_i / n_i (the same draws for all three lines). */
export function race(levels: readonly Level[], pick: number, seed: number, visits = VISITS): Race {
  const m = levels.length, rate = levels.map((l) => l.k / l.n), price = levels.map((l) => l.price);
  const rpv = levels.map(perVisit), bestIdx = rpv.indexOf(Math.max(...rpv));
  const draw = rng(seed), ts = rng(seed ^ 0x9e3779b9);
  const n = new Array(m).fill(0), k = new Array(m).fill(0);
  const out: Race = { you: [], prim: [], best: [], bestIdx, primVisits: n };
  let you = 0, prim = 0, best = 0;
  for (let t = 1; t <= visits; t++) {
    const u = draw();
    if (u < rate[pick]) you += price[pick];
    if (u < rate[bestIdx]) best += price[bestIdx];
    let a = 0, top = -1;
    for (let i = 0; i < m; i++) { const s = price[i] * beta(1 + k[i], 1 + n[i] - k[i], ts); if (s > top) { top = s; a = i; } }
    n[a]++;
    if (u < rate[a]) { k[a]++; prim += price[a]; }
    if (t % STEP === 0 || t === visits) { out.you.push(you); out.prim.push(prim); out.best.push(best); }
  }
  return out;
}

const usd = (v: number) => `$${Math.round(v).toLocaleString("en-US")}`;
const title = (s: string) => (s.length <= 2 ? s.toUpperCase() : s.charAt(0).toUpperCase() + s.slice(1));

export function Challenge() {
  const [itemId, setItemId] = useState(DEFAULT_ID);
  const [pick, setPick] = useState<number | null>(null);
  const [tries, setTries] = useState(0);
  const [res, setRes] = useState<Race | null>(null);
  const [t, setT] = useState(0);
  const item = ITEMS.find((it) => it.id === itemId) ?? ITEMS[0];
  const levels = item.levels;

  useEffect(() => {
    if (!res) return;
    let raf = 0; const start = performance.now();
    const tick = (now: number) => { const p = Math.max(0, Math.min(1, (now - start) / 7000)); setT(p); if (p < 1) raf = requestAnimationFrame(tick); };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [res]);

  const reset = () => { setPick(null); setRes(null); setT(0); };
  const choose = (i: number) => { if (res) return; setPick(i); setT(0); setRes(race(levels, i, 1 + tries)); setTries(tries + 1); };
  const done = res !== null && t >= 1;

  const W = 1000, H = 300, L = 8, R = 300, T = 14, B = 30, P = res ? res.you.length : 1;
  const at = (arr: number[], f: number) => { const pos = f * P, i = Math.min(P, Math.floor(pos)); const a = i === 0 ? 0 : arr[i - 1], b = arr[Math.min(P - 1, i)]; return a + (b - a) * (pos - i); };
  const max = res ? Math.max(1, ...res.best, ...res.prim, ...res.you) : 1;
  const x = (i: number) => L + (i / P) * (W - L - R), y = (v: number) => H - B - (v / max) * (H - T - B);
  const lines = res && pick !== null ? [
    { key: "best", label: `Best price in hindsight ($${levels[res.bestIdx].price.toFixed(2)})`, arr: res.best, color: "var(--ink-3)", w: 1.5, dash: "5 6" },
    { key: "you", label: `Your price ($${levels[pick].price.toFixed(2)})`, arr: res.you, color: "#ff9f0a", w: 2.5, dash: undefined },
    { key: "prim", label: "Primordial", arr: res.prim, color: "var(--accent)", w: 3.5, dash: undefined },
  ] : [];
  const ends = lines.map((l) => ({ l, v: at(l.arr, t), yy: y(at(l.arr, t)) })).sort((a, b) => a.yy - b.yy);
  for (let i = 1; i < ends.length; i++) if (ends[i].yy - ends[i - 1].yy < 28) ends[i].yy = ends[i - 1].yy + 28;
  const youEnd = res ? res.you[P - 1] : 0, primEnd = res ? res.prim[P - 1] : 0, bestEnd = res ? res.best[P - 1] : 0;
  const primMost = res ? res.primVisits.indexOf(Math.max(...res.primVisits)) : 0;

  return (
    <div className="mx-auto max-w-5xl">
      <div className="mb-4 flex flex-wrap gap-2">
        {ITEMS.map((it) => (
          <button key={it.id} type="button" onClick={() => { setItemId(it.id); reset(); }} className={`rounded-full border px-4 py-1.5 text-sm ${it.id === item.id ? "border-ink bg-ink text-ground" : "border-hairline text-ink-2 hover:border-[#3a3a40]"}`}>
            {title(it.brand)} {it.kind}
          </button>
        ))}
      </div>
      <div className="mb-1 text-3xl font-semibold tracking-tight">{title(item.brand)} {item.kind}</div>
      <div className="mb-5 text-lg text-ink-2">The store sold it at these five prices. Which one earns the most per visitor? Tap it.</div>
      <div data-tour="challenge" className="grid grid-cols-5 gap-3">
        {levels.map((l, i) => {
          const mine = pick === i, best = done && i === res!.bestIdx;
          return (
            <button key={l.price} type="button" disabled={res !== null} onClick={() => choose(i)}
              className={`rounded-2xl border py-6 text-center text-2xl font-semibold tabular-nums transition-colors md:text-3xl ${mine ? "border-[#ff9f0a] bg-[#ff9f0a14] text-[#ff9f0a]" : best ? "border-sale text-sale" : "border-hairline"} ${res === null ? "hover:border-ink-2" : mine || best ? "" : "opacity-50"}`}>
              ${l.price.toFixed(2)}
              <div className="mt-1 h-5 text-sm font-normal">{mine ? "your price" : best ? "best" : ""}</div>
            </button>
          );
        })}
      </div>
      {res && (
        <div className="mt-5 rounded-2xl border border-hairline p-5">
          <div className="mb-2 flex flex-wrap items-center gap-4">
            <div className="text-lg">
              {done
                ? <>{primEnd > youEnd ? "Primordial earned more than your price this run" : primEnd < youEnd ? "Your price beat Primordial this run" : "A tie this run"}: you {usd(youEnd)}, Primordial {usd(primEnd)}, best price in hindsight {usd(bestEnd)}.</>
                : <>{Math.round(t * VISITS).toLocaleString("en-US")} of {VISITS.toLocaleString("en-US")} simulated visits</>}
            </div>
            {done && <button type="button" onClick={reset} className="rounded-full border border-hairline px-5 py-2 text-ink-2">Try again</button>}
          </div>
          <svg viewBox={`0 0 ${W} ${H}`} className="w-full" style={{ height: H }}>
            <line x1={L} y1={H - B} x2={W - R} y2={H - B} stroke="var(--hairline)" />
            {[500, 1000, 1500, 2000].map((v) => <text key={v} x={x((v / VISITS) * P)} y={H - 8} fill="var(--ink-3)" fontSize="13" textAnchor="middle">{v.toLocaleString("en-US")} visits</text>)}
            {lines.map((l) => {
              const upto = t * P;
              const pts = [[x(0), y(0)], ...l.arr.map((v, i) => [x(i + 1), y(v)]).filter((_, i) => i + 1 <= upto), [x(upto), y(at(l.arr, t))]];
              return <polyline key={l.key} points={pts.map((p) => p.join(",")).join(" ")} fill="none" stroke={l.color} strokeWidth={l.w} strokeDasharray={l.dash} strokeLinecap="round" strokeLinejoin="round" />;
            })}
            {ends.map(({ l, v, yy }) => (
              <g key={l.key}>
                <circle cx={x(t * P)} cy={y(v)} r={l.key === "prim" ? 6 : 4} fill={l.color} className={l.key === "prim" ? "glow" : ""} />
                <text x={x(t * P) + 14} y={yy + 5} fill={l.color} fontSize={l.key === "prim" ? 17 : 14} fontWeight={l.key === "prim" ? 700 : 400}>{usd(v)} {l.label}</text>
              </g>
            ))}
          </svg>
          <div className="mt-1 text-xs text-ink-3">Recorded prices and purchase rates from one store (REES46, 2019). Prices ran on different days; visits here are simulated at those recorded rates.</div>
          {done && (
            <table className="mt-4 w-full text-sm tabular-nums">
              <thead className="text-left text-ink-3">
                <tr><th className="py-1 font-normal">Price</th><th className="font-normal">Recorded views</th><th className="font-normal">Bought</th><th className="font-normal">Buy rate</th><th className="font-normal">Revenue per visitor</th><th className="font-normal">Primordial&apos;s visits this run</th></tr>
              </thead>
              <tbody>
                {levels.map((l, i) => (
                  <tr key={l.price} className={`border-t border-hairline ${i === res.bestIdx ? "text-sale" : i === pick ? "text-[#ff9f0a]" : ""}`}>
                    <td className="py-1.5">${l.price.toFixed(2)}{i === pick ? " · your price" : ""}{i === res.bestIdx ? " · best" : ""}</td>
                    <td>{l.n.toLocaleString("en-US")}</td>
                    <td>{l.k}</td>
                    <td>{((100 * l.k) / l.n).toFixed(1)}%</td>
                    <td>${perVisit(l).toFixed(2)}</td>
                    <td>{res.primVisits[i].toLocaleString("en-US")}{i === primMost ? " · most" : ""}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}
    </div>
  );
}
