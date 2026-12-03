"use client";
// The founder's answer, on the main screen: what to launch (and how sure we are), every buyer visit as a dot,
// and the 200 simulated markets that real sales prune. (Lead, 3 Dec, Vato's ask.)
import { useEffect, useMemo, useRef, useState } from "react";
import type { AgentDecision } from "@/buyers/agent";
import type { BuyerType, Twin, Variant } from "@/contracts";
import { realRate } from "@/world/real";
import { aliveTwins, fitTerms, predictAt } from "./twinCurve";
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

/** Every buyer visit as a dot, in one band per generation (oldest on top). In a band the buys come first, so each
 * band reads as a fill bar: if later generations sell better, they are visibly greener, and only then. A buy is a
 * brighter green the more it paid. Revenue counts paid test-mode orders only. Live: waiting dots flicker in the
 * current generation's band and land one by one. */
export function BuyerGrid({ decisions, variants, running, expected, inFlight = 0 }: { decisions: AgentDecision[]; variants: Variant[]; running: boolean; expected: number; inFlight?: number }) {
  const ds = useMemo(() => decisions.filter((d) => !d.reason.startsWith("error:")).sort((a, b) => a.at.localeCompare(b.at)), [decisions]);
  const byId = useMemo(() => new Map(variants.map((v) => [v.id, v])), [variants]);
  // New decisions land a few at a time (faster when many are waiting), never all at once.
  const [shown, setShown] = useState(ds.length);
  useEffect(() => {
    if (shown === ds.length) return;
    const t = setTimeout(() => setShown((x) => (x > ds.length ? ds.length : Math.min(ds.length, x + Math.max(1, Math.ceil((ds.length - x) / 25))))), 70);
    return () => clearTimeout(t);
  }, [ds.length, shown]);
  const n = Math.min(shown, ds.length);
  const waiting = running ? Math.max(0, expected - inFlight) : ds.length - n;
  const current = variants.reduce((m, v) => (v.status === "live" ? Math.max(m, v.generation) : m), -1);

  const { bands, bought, revenue, lo, hi } = useMemo(() => {
    const m = new Map<number, { gen: number; rows: { d: AgentDecision; i: number; price: number }[]; buys: number; cents: number }>();
    let bought = 0, revenue = 0, lo = Infinity, hi = 0;
    ds.slice(0, n).forEach((d, i) => {
      const v = byId.get(d.variant_id);
      if (!v) return;
      const b = m.get(v.generation) ?? { gen: v.generation, rows: [], buys: 0, cents: 0 };
      b.rows.push({ d, i, price: v.price_cents });
      if (d.buy) { b.buys++; bought++; lo = Math.min(lo, v.price_cents); hi = Math.max(hi, v.price_cents); }
      if (d.buy && d.paid === true) { b.cents += v.price_cents; revenue += v.price_cents; }
      m.set(v.generation, b);
    });
    if (waiting > 0 && running && current >= 0 && !m.has(current)) m.set(current, { gen: current, rows: [], buys: 0, cents: 0 });
    const bands = [...m.values()].sort((a, b) => a.gen - b.gen);
    for (const b of bands) b.rows.sort((x, y) => Number(y.d.buy) - Number(x.d.buy) || y.price - x.price || x.i - y.i);
    return { bands, bought, revenue, lo, hi };
  }, [ds, n, byId, waiting, running, current]);

  const euros = useCountUp(revenue / 100);
  const last = ds[n - 1];
  const first = bands.find((b) => b.rows.length), latest = [...bands].reverse().find((b) => b.rows.length);
  // Cumulative paid revenue after each generation, as a thin line: flat when a generation earned nothing.
  const cum = bands.reduce<number[]>((a, b) => [...a, (a.at(-1) ?? 0) + b.cents], []);
  const scroller = useRef<HTMLDivElement>(null);
  useEffect(() => { const el = scroller.current; if (el) el.scrollTop = el.scrollHeight; }, [n, bands.length, waiting]);
  const shade = (price: number) => { const t = hi > lo ? (price - lo) / (hi - lo) : 1; return { background: `color-mix(in srgb, var(--sale) ${Math.round(38 + 62 * t)}%, #0c2a16)`, boxShadow: t > 0.6 ? "0 0 7px var(--sale)" : undefined }; };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="mb-1 flex items-end justify-between gap-3 text-ink-2">
        <span><span className="text-2xl font-semibold tabular-nums text-ink">{n}</span> visits · <span className="font-medium text-sale">{bought} bought</span> · <span className="font-semibold tabular-nums text-ink">€{Math.round(euros ?? 0).toLocaleString()}</span> <span className="text-sm text-ink-3">test-mode revenue</span></span>
        {cum.length > 1 && (
          <svg viewBox="0 0 100 24" className="h-6 w-24 shrink-0" preserveAspectRatio="none" aria-label="cumulative test-mode revenue by generation">
            <polyline points={cum.map((c, i) => `${(i / (cum.length - 1)) * 100},${22 - (c / Math.max(1, cum.at(-1)!)) * 20}`).join(" ")} fill="none" stroke="var(--sale)" strokeWidth="2" vectorEffect="non-scaling-stroke" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        )}
      </div>
      <div className="mb-2 h-5 text-sm text-ink-3">
        {waiting > 0 ? (running ? `${waiting} agents reading the page…` : "results arriving…") : first && latest && first !== latest ? <>Buy rate: {Math.round((100 * first.buys) / first.rows.length)}% in gen {first.gen} → <span className="text-ink-2">{Math.round((100 * latest.buys) / latest.rows.length)}% in gen {latest.gen}</span> · brighter green paid more</> : null}
      </div>
      <div ref={scroller} className="min-h-0 flex-1 space-y-[5px] overflow-y-auto pr-1" style={{ maxHeight: 250 }}>
        {bands.map((b) => (
          <div key={b.gen} className="flex items-start gap-2">
            <div className="w-[118px] shrink-0 text-xs leading-[14px] tabular-nums text-ink-3">
              <span className="font-medium text-ink-2">Gen {b.gen}</span> · {b.buys}/{b.rows.length}{b.rows.length > 0 && <> · {Math.round((100 * b.buys) / b.rows.length)}%</>}
              <div className={b.cents ? "text-sale" : ""}>€{Math.round(b.cents / 100).toLocaleString()}</div>
            </div>
            <div className="flex flex-1 flex-wrap content-start gap-[3px] pt-[2px]">
              {b.rows.map(({ d, i, price }) => (
                <span key={i} title={`${d.persona} · ${d.engine ?? "claude"} · €${(price / 100).toFixed(0)}\n${d.buy ? "bought" : "passed"}: ${d.reason}`} className={`h-[9px] w-[9px] rounded-full ${i >= n - 12 && waiting > 0 ? "dot-land" : ""} ${d.buy ? (i % 4 === 0 ? "twinkle" : "") : "bg-[#34343a]"}`} style={d.buy ? { ...shade(price), animationDelay: `${(i * 613) % 5500}ms` } : undefined} />
              ))}
              {running && b.gen === current && Array.from({ length: waiting }, (_, i) => <span key={`w${i}`} className="dot-think h-[9px] w-[9px] rounded-full" style={{ animationDelay: `${(i * 137) % 900}ms` }} />)}
            </div>
          </div>
        ))}
      </div>
      {last && waiting > 0 && <div className="mt-2 line-clamp-1 text-sm italic text-ink-3">{last.buy ? "bought" : "passed"}: “{last.reason}”</div>}
      {!ds.length && !running && <div className="grid flex-1 place-items-center text-ink-3">No buyers yet. Press Send buyers.</div>}
    </div>
  );
}

/** The market twin as a picture: one faint line per candidate demand curve (buy rate against price, drawn for the
 * leading version), the twin's average as the bold line, and what buyers actually did as dots (one per tested
 * version, bigger = more visits). Dots above the lines mean the twin is predicting too few sales. Lines glide to
 * their new place when a generation corrects the twin. */
export function TwinFan({ twins, variants, buyerTypes, salesBy, viewsBy, rep }: { twins: Twin[]; variants: Variant[]; buyerTypes: BuyerType[]; salesBy: Map<string, number>; viewsBy: Map<string, number>; rep: Variant | null }) {
  const model = useMemo(() => {
    const alive = aliveTwins(twins);
    const obs = variants.map((v) => ({ v, n: viewsBy.get(v.id) ?? 0, k: Math.min(salesBy.get(v.id) ?? 0, viewsBy.get(v.id) ?? 0) })).filter((x) => x.n > 0);
    const base = rep ?? obs[0]?.v ?? variants[0];
    if (!alive.length || !buyerTypes.length || !base) return null;
    const prices = (obs.length ? obs.map((x) => x.v) : variants).map((v) => v.price_cents);
    const x0 = Math.max(100, Math.min(...prices) * 0.5), x1 = Math.max(...prices) * 1.3;
    const xs = Array.from({ length: 26 }, (_, i) => x0 + ((x1 - x0) * i) / 25);
    const terms = fitTerms(base, buyerTypes);
    const curves = alive.map(({ t, w }) => ({ w, ys: xs.map((x) => predictAt(t.params, base.product_type, x, terms)) })).sort((a, b) => a.ys[12] - b.ys[12]);
    const mean = xs.map((_, i) => curves.reduce((a, c) => a + c.w * c.ys[i], 0));
    // Pooled check over every tested version, each predicted with its own text and price.
    const visits = obs.reduce((a, x) => a + x.n, 0), sold = obs.reduce((a, x) => a + x.k, 0);
    const expected = obs.reduce((a, x) => { const tm = fitTerms(x.v, buyerTypes); return a + x.n * alive.reduce((s, { t, w }) => s + w * predictAt(t.params, x.v.product_type, x.v.price_cents, tm), 0); }, 0);
    const top = Math.min(1, Math.max(0.05, ...mean, ...obs.map((x) => x.k / x.n)) * 1.12);
    return { xs, x0, x1, curves, mean, obs, top, alive: alive.length, visits, sold, expected, base };
  }, [twins, variants, buyerTypes, salesBy, viewsBy, rep]);
  const actual = useCountUp(model && model.visits ? (100 * model.sold) / model.visits : null);
  const said = useCountUp(model && model.visits ? (100 * model.expected) / model.visits : null);
  if (!model) return <div className="grid flex-1 place-items-center text-center text-ink-3">The demand curves appear when an idea is planted.</div>;
  const W = 480, H = 210, L = 34, R = 8, T = 8, B = 24;
  const X = (c: number) => L + ((c - model.x0) / (model.x1 - model.x0)) * (W - L - R), Y = (p: number) => H - B - (Math.min(p, model.top) / model.top) * (H - T - B);
  const path = (ys: number[]) => ys.map((y, i) => `${i ? "L" : "M"}${X(model.xs[i]).toFixed(1)} ${Y(y).toFixed(1)}`).join(" ");
  const ticks = [0, 0.5, 1].map((f) => model.x0 + f * (model.x1 - model.x0));
  const gap = model.visits ? model.sold - model.expected : 0;
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="mb-1 text-ink-2">
        {model.visits > 0
          ? <>Buyers bought <span className="text-2xl font-semibold tabular-nums text-sale">{Math.round(actual ?? 0)}%</span> of visits · the twin now says <span className="text-2xl font-semibold tabular-nums text-ink">{Math.round(said ?? 0)}%</span></>
          : <><span className="text-2xl font-semibold tabular-nums text-ink">{model.alive}</span> demand curves, no buyer visits yet</>}
      </div>
      <div className="mb-2 text-sm text-ink-3">
        Each faint line is one guess at how the buy rate falls as the price rises. Green dots are what agent buyers did.{" "}
        {model.visits > 0 && Math.abs(gap) / model.visits > 0.03 && <span className="text-ink-2">Dots {gap > 0 ? "above" : "below"} the lines: the twin is predicting too {gap > 0 ? "few" : "many"} sales.</span>}
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Market twin demand curves against observed buy rates">
        <defs><clipPath id="fan-clip"><rect x={L} y={T} width={W - L - R} height={H - T - B} /></clipPath></defs>
        {[0, 0.5, 1].map((f) => (
          <g key={f}>
            <line x1={L} x2={W - R} y1={Y(f * model.top)} y2={Y(f * model.top)} stroke="var(--hairline)" />
            <text x={L - 6} y={Y(f * model.top) + 4} fill="var(--ink-3)" fontSize="11" textAnchor="end">{Math.round(100 * f * model.top)}%</text>
          </g>
        ))}
        {ticks.map((c, i) => <text key={i} x={X(c)} y={H - 6} fill="var(--ink-3)" fontSize="11" textAnchor={i === 0 ? "start" : i === 2 ? "end" : "middle"}>€{Math.round(c / 100)}</text>)}
        <g clipPath="url(#fan-clip)">
          {model.curves.map((c, i) => <path key={i} d={path(c.ys)} fill="none" stroke="var(--accent)" strokeWidth="1" opacity={0.13} className="fan-line" />)}
          <path d={path(model.mean)} fill="none" stroke="var(--ink)" strokeWidth="2.5" strokeLinecap="round" className="fan-line" />
          {model.obs.map((o) => (
            <circle key={o.v.id} cx={X(o.v.price_cents)} cy={Y(o.k / o.n)} r={Math.min(9, 2.5 + Math.sqrt(o.n))} fill="var(--sale)" fillOpacity={o.v.status === "live" ? 0.9 : 0.45} stroke="#0b0b0d" strokeWidth="1" className={o.v.status === "live" ? "twinkle" : ""}>
              <title>{`${o.v.title}\n€${(o.v.price_cents / 100).toFixed(0)} · ${o.k} of ${o.n} agent buyers bought`}</title>
            </circle>
          ))}
        </g>
      </svg>
      <div className="mt-1 line-clamp-1 text-xs text-ink-3">White line: the twin&apos;s average. Curves drawn for “{model.base.title}” at each price; bigger dot = more visits.</div>
    </div>
  );
}
