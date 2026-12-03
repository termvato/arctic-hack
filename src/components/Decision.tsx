"use client";
// The founder's answer, on the main screen: what to launch (and how sure we are), every buyer visit as a dot,
// and the 200 simulated markets that real sales prune. (Lead, 3 Dec, Vato's ask.)
import { useEffect, useMemo, useState } from "react";
import type { AgentDecision } from "@/buyers/agent";
import type { Twin, Variant } from "@/contracts";
import { realRate } from "@/world/real";
import { useCountUp } from "./useCountUp";

// Small seeded generator: the same data always shows the same confidence.
function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
}
function gamma(a: number, r: () => number): number {
  if (a < 1) return gamma(a + 1, r) * Math.pow(r() || 1e-9, 1 / a);
  const d = a - 1 / 3, c = 1 / Math.sqrt(9 * d);
  for (;;) {
    let x = 0, v = 0;
    do {
      const u1 = r() || 1e-9, u2 = r();
      x = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
      v = 1 + c * x;
    } while (v <= 0);
    v = v * v * v;
    if (Math.log(r() || 1e-9) < 0.5 * x * x + d - d * v + d * Math.log(v)) return d * v;
  }
}
const hash = (s: string) => { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return h; };
const beta = (a: number, b: number, r: () => number) => { const x = gamma(a, r); return x / (x + gamma(b, r)); };

export type Pick = { v: Variant; n: number; k: number; perVisit: number; sure: number; real: number };

/** The version to launch: highest revenue per buyer visit among versions buyers have seen. `sure` is the chance it
 * truly earns the most per visit, from 2,000 draws of each version's Beta(1 + sales, 1 + misses) buy rate. */
export function pickWinner(variants: Variant[], salesBy: Map<string, number>, viewsBy: Map<string, number>, agentMean: number): Pick | null {
  const seen = variants.map((v) => ({ v, n: viewsBy.get(v.id) ?? 0, k: Math.min(salesBy.get(v.id) ?? 0, viewsBy.get(v.id) ?? 0) })).filter((x) => x.n >= 3);
  if (!seen.length) return null;
  const r = rng(seen.reduce((a, x) => a + x.n * 31 + x.k * 7, 17));
  const wins = seen.map(() => 0);
  for (let i = 0; i < 2000; i++) {
    let best = 0, bestR = -1;
    seen.forEach((x, j) => { const R = x.v.price_cents * beta(1 + x.k, 1 + x.n - x.k, r); if (R > bestR) { bestR = R; best = j; } });
    wins[best]++;
  }
  const j = wins.indexOf(Math.max(...wins));
  const x = seen[j];
  return { ...x, perVisit: (x.v.price_cents * (x.k + 1)) / (x.n + 2), sure: wins[j] / 2000, real: realRate(x.k, x.n, agentMean || 0.3) };
}

export function LaunchThis({ pick }: { pick: Pick | null }) {
  const sure = useCountUp(pick ? pick.sure * 100 : null);
  const price = useCountUp(pick ? pick.v.price_cents / 100 : null);
  const perVisit = useCountUp(pick ? pick.perVisit / 100 : null);
  if (!pick) return <div className="grid flex-1 place-items-center text-center text-ink-3">Send buyers to see which version to launch.</div>;
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="line-clamp-2 text-xl font-semibold leading-snug" title={pick.v.title}>{pick.v.title}</div>
      <div className="mt-3 flex items-baseline gap-3">
        <span className="text-5xl font-semibold tabular-nums tracking-tight">€{Math.round(price ?? 0)}</span>
        <span className="text-ink-2">{pick.k} of {pick.n} agent buyers bought</span>
      </div>
      <div className="mt-3 text-sm text-ink-2">
        <span className="font-medium text-ink">Ahead in {Math.round(sure ?? 0)}% of draws</span> among the piloted versions
        <span className="text-ink-3"> · about €{(perVisit ?? 0).toFixed(2)} per agent visit · real shoppers: about {Math.round(pick.real * 1000)} in 1,000</span>
      </div>
    </div>
  );
}

/** One dot per buyer visit, oldest first: green bought, grey passed. Live: while a round runs, waiting dots flicker
 * (an agent is reading the page); when decisions arrive they land one by one. */
export function BuyerGrid({ decisions, running, expected, inFlight = 0 }: { decisions: AgentDecision[]; running: boolean; expected: number; inFlight?: number }) {
  const ds = useMemo(() => decisions.filter((d) => !d.reason.startsWith("error:")).sort((a, b) => a.at.localeCompare(b.at)), [decisions]);
  // New decisions land a few at a time (faster when many are waiting), never all at once.
  const [shown, setShown] = useState(ds.length);
  useEffect(() => {
    if (shown === ds.length) return;
    const t = setTimeout(() => setShown((x) => (x > ds.length ? ds.length : Math.min(ds.length, x + Math.max(1, Math.ceil((ds.length - x) / 25))))), 70);
    return () => clearTimeout(t);
  }, [ds.length, shown]);
  const n = Math.min(shown, ds.length);
  const visible = ds.slice(0, n);
  const bought = visible.filter((d) => d.buy).length;
  const waiting = running ? Math.max(0, expected - inFlight) : ds.length - n;
  const last = visible.at(-1);
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="mb-3 flex items-baseline justify-between gap-3 text-ink-2">
        <span><span className="text-2xl font-semibold tabular-nums text-ink">{n}</span> visits · <span className="font-medium text-sale">{bought} bought</span></span>
        {waiting > 0 && <span className="text-sm text-ink-3">{running ? `${waiting} agents reading the page…` : "results arriving…"}</span>}
      </div>
      <div className="flex flex-wrap content-start gap-[5px] overflow-hidden">
        {visible.map((d, i) => (
          <span key={i} title={`${d.persona} · ${d.engine ?? "claude"}\n${d.buy ? "bought" : "passed"}: ${d.reason}`} className={`h-3 w-3 rounded-full ${i >= n - 12 && waiting > 0 ? "dot-land" : ""} ${d.buy ? `bg-sale shadow-[0_0_8px_var(--sale)] ${i % 3 === 0 ? "twinkle" : ""}` : "bg-[#3a3a40]"}`} style={d.buy ? { animationDelay: `${(i * 613) % 5500}ms` } : undefined} />
        ))}
        {Array.from({ length: waiting }, (_, i) => <span key={`w${i}`} className="dot-think h-3 w-3 rounded-full" style={{ animationDelay: `${(i * 137) % 900}ms` }} />)}
      </div>
      {last && waiting > 0 && <div className="mt-3 line-clamp-1 text-sm italic text-ink-3">{last.buy ? "bought" : "passed"}: “{last.reason}”</div>}
      {!ds.length && !running && <div className="grid flex-1 place-items-center text-ink-3">No buyers yet. Press Send buyers.</div>}
    </div>
  );
}

/** One dot per guess about how this market behaves. White: its forecast still matches the real sales. Red: it missed
 * the real sales and was dropped. Dots that were just dropped turn red one after another. */
export function MarketGrid({ twins, generation }: { twins: Twin[]; generation: number | undefined }) {
  const [seenGen] = useState(generation);
  const alive = twins.filter((t) => t.alive).length, dead = twins.length - alive;
  const sorted = [...twins].sort((a, b) => Number(b.alive) - Number(a.alive) || (a.died_generation ?? 0) - (b.died_generation ?? 0));
  let k = 0;
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="mb-1 text-ink-2">
        <span className="text-2xl font-semibold tabular-nums text-ink">{alive}</span> guesses still match the pilot sales{dead > 0 && <> · <span className="font-medium text-death">{dead} dropped</span></>}
      </div>
      <div className="mb-3 text-sm text-ink-3">Each dot is one guess about these buyers: how much price matters, who it suits. A guess whose sales forecast misses the pilot sales turns red and is dropped.</div>
      <div className="flex flex-wrap content-start gap-[4px] overflow-hidden">
        {sorted.map((t) => {
          const fresh = !t.alive && generation !== undefined && generation !== seenGen && t.died_generation === generation;
          return <span key={t.id} title={t.alive ? "forecast still matches the real sales" : `forecast missed the real sales in generation ${t.died_generation ?? "?"}`} className={`h-2 w-2 rounded-full ${t.alive ? `bg-ink ${hash(t.id) % 4 === 0 ? "twinkle" : ""}` : fresh ? "dot-out" : "bg-death opacity-70"}`} style={fresh ? { animationDelay: `${k++ * 25}ms` } : t.alive ? { animationDelay: `${hash(t.id) % 5500}ms` } : undefined} />;
        })}
      </div>
    </div>
  );
}
