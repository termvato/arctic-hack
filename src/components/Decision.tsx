"use client";
// The founder's answer, on the main screen: what to launch (and how sure we are), every buyer visit as a dot,
// and the 200 simulated markets that real sales prune. (Lead, 3 Dec, Vato's ask.)
import type { AgentDecision } from "@/buyers/agent";
import type { Twin, Variant } from "@/contracts";
import { realRate } from "@/world/real";
import { fmtEur } from "./Label";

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
  if (!pick) return <div className="grid flex-1 place-items-center text-center text-ink-3">Send buyers to see which version to launch.</div>;
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="line-clamp-2 text-xl font-semibold leading-snug" title={pick.v.title}>{pick.v.title}</div>
      <div className="mt-3 flex items-baseline gap-3">
        <span className="text-5xl font-semibold tabular-nums tracking-tight">{fmtEur(pick.v.price_cents)}</span>
        <span className="text-ink-2">{pick.k} of {pick.n} agent buyers bought</span>
      </div>
      <div className="mt-3 text-sm text-ink-2">
        <span className="font-medium text-ink">{Math.round(pick.sure * 100)}% sure</span> it earns the most per visit
        <span className="text-ink-3"> · about €{(pick.perVisit / 100).toFixed(2)} per agent visit · real shoppers: about {Math.round(pick.real * 1000)} in 1,000</span>
      </div>
    </div>
  );
}

/** One dot per buyer visit, oldest first: green bought, grey passed. While a round runs, waiting dots pulse. */
export function BuyerGrid({ decisions, running, expected }: { decisions: AgentDecision[]; running: boolean; expected: number }) {
  const ds = decisions.filter((d) => !d.reason.startsWith("error:")).sort((a, b) => a.at.localeCompare(b.at));
  const bought = ds.filter((d) => d.buy).length;
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="mb-3 text-ink-2">
        <span className="text-2xl font-semibold tabular-nums text-ink">{ds.length}</span> visits · <span className="font-medium text-sale">{bought} bought</span>
      </div>
      <div className="flex flex-wrap content-start gap-[5px] overflow-hidden">
        {ds.map((d, i) => (
          <span key={i} title={`${d.persona} · ${d.engine ?? "claude"}\n${d.buy ? "bought" : "passed"}: ${d.reason}`} className={`h-3 w-3 rounded-full ${d.buy ? "bg-sale" : "bg-[#3a3a40]"}`} />
        ))}
        {running && Array.from({ length: expected }, (_, i) => <span key={`w${i}`} className="h-3 w-3 animate-pulse rounded-full border border-[var(--ink-3)]" />)}
      </div>
      {!ds.length && !running && <div className="grid flex-1 place-items-center text-ink-3">No buyers yet.</div>}
    </div>
  );
}

/** One dot per simulated market: white still fits the real sales, red was proven wrong and removed. */
export function MarketGrid({ twins }: { twins: Twin[] }) {
  const alive = twins.filter((t) => t.alive).length, dead = twins.length - alive;
  const sorted = [...twins].sort((a, b) => Number(b.alive) - Number(a.alive));
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="mb-3 text-ink-2">
        <span className="text-2xl font-semibold tabular-nums text-ink">{alive}</span> still fit real sales{dead > 0 && <> · <span className="font-medium text-death">{dead} proven wrong</span></>}
      </div>
      <div className="flex flex-wrap content-start gap-[4px] overflow-hidden">
        {sorted.map((t) => <span key={t.id} title={t.alive ? "still fits the real sales" : `proven wrong in generation ${t.died_generation ?? "?"}`} className={`h-2 w-2 rounded-full ${t.alive ? "bg-ink" : "bg-death opacity-70"}`} />)}
      </div>
    </div>
  );
}
