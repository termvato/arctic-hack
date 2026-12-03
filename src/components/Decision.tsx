"use client";
// The founder's answer, on the main screen: what to launch (and how sure we are), every buyer visit as a dot,
// and the 200 simulated markets that real sales prune. (Lead, 3 Dec, Vato's ask.)
import { useEffect, useMemo, useRef, useState } from "react";
import type { AgentDecision } from "@/buyers/agent";
import type { BuyerType, Twin, Variant } from "@/contracts";
import { realRate } from "@/world/real";
import { useHumanMarket } from "./Humans";
import { aliveTwins, fitTerms, predictAt } from "./twinCurve";
import { useCountUp } from "./useCountUp";
import { fmtEur } from "./Label";
import { truncate, twinByParam, versionTitle } from "./whatMattered";
import { VersionLabel } from "./WhatMattered";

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

export type Ranked = { v: Variant; n: number; k: number; share: number };
export type Pick = { v: Variant; n: number; k: number; perVisit: number; sure: number; real: number; top: Ranked[] };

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
  const top = seen.map((y, i) => ({ ...y, share: wins[i] / 2000 })).sort((a, b) => b.share - a.share).slice(0, 3);
  return { ...x, perVisit: (x.v.price_cents * (x.k + 1)) / (x.n + 2), sure: wins[j] / 2000, real: realRate(x.k, x.n, agentMean || 0.3), top };
}

/** Under this share of draws the leader is only leading, not a winner. */
export const CLEAR_WINNER = 0.5;

export function LaunchThis({ pick }: { pick: Pick | null }) {
  const sure = useCountUp(pick ? pick.sure * 100 : null);
  const perVisit = useCountUp(pick && pick.n ? (pick.v.price_cents * pick.k) / pick.n / 100 : null);
  const human = useHumanMarket(pick?.v, pick?.real ?? null, pick?.n ?? 0) ?? { rate: pick?.real ?? 0, lo: 0, hi: 0, prior_visits: 0, pilot_visits: 1 }; // the range is shown only while the synthetic panel is the whole estimate
  if (!pick) return <div className="grid flex-1 place-items-center py-6 text-center text-ink-3">Send buyers to see which version to launch.</div>;
  const clear = pick.sure >= CLEAR_WINNER;
  return (
    <div className="flex min-h-0 flex-col">
      <div className="text-xs font-medium uppercase tracking-wider text-ink-3">{clear ? "1 · launch this" : "1 · leading so far"}</div>
      <div className="mt-1 flex items-start justify-between gap-4">
        <dl className="grid min-w-0 flex-1 grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-0.5 text-[17px] leading-snug" title={versionTitle(pick.v)}>
          <dt className="text-ink-3">For</dt><dd className="truncate font-semibold">{pick.v.audience}</dd>
          <dt className="text-ink-3">Format</dt><dd className="truncate font-semibold">{pick.v.product_type}</dd>
          <dt className="text-ink-3">Wording</dt><dd className="truncate font-semibold">“{truncate(pick.v.pitch, 90)}”</dd>
          <dt className="text-ink-3">Price</dt><dd className="truncate font-semibold tabular-nums">{fmtEur(pick.v.price_cents)}</dd>
        </dl>
        <div className="shrink-0 text-right">
          <div className={`text-4xl font-semibold tabular-nums tracking-tight ${clear ? "text-sale" : "text-ink"}`}>{Math.round(sure ?? 0)}%</div>
          <div className="text-xs text-ink-3">of draws ahead</div>
        </div>
      </div>
      <div className="mt-3 text-sm">
        <div className="font-medium text-ink">Agent market · <span className="text-sale">measured</span></div>
        <div className="truncate text-ink-2">bought {pick.k} of {pick.n} agent visits · €{(perVisit ?? 0).toFixed(2)} per agent visit</div>
        <div className="mt-2 border-t border-hairline pt-2 font-medium text-ink">Human market · <span className="text-ink-3">modelled</span></div>
        <div className="truncate text-ink-2" title="Synthetic humans as a capped prior, then the pilot's ranking rescaled to the buy-rate level of recorded human shop sessions (REES46). docs/SYNTHETIC_HUMANS.md">about {Math.round(human.rate * 1000)} in 1,000 visitors{human.pilot_visits === 0 && human.hi > human.lo ? ` (${Math.round(human.lo * 1000)}–${Math.round(human.hi * 1000)})` : ""} · €{Math.round(human.rate * 1000 * (pick.v.price_cents / 100)).toLocaleString()} per 1,000 visitors</div>
        <div className="truncate text-xs text-ink-3">{human.prior_visits > 0 ? `synthetic humans, calibrated to recorded shop data · worth ${human.prior_visits} visits of evidence` : "modelled from recorded shop data, not measured"}</div>
      </div>
      {pick.top.length > 1 && (
        <ol className="mt-3 border-t border-hairline">
          {pick.top.slice(1).map((r, i) => (
            <li key={r.v.id} className="flex items-center gap-3 border-b border-hairline py-1.5 text-sm last:border-b-0">
              <span className="w-4 shrink-0 tabular-nums text-ink-3">{i + 2}</span>
              <VersionLabel v={r.v} className="flex-1 text-ink-2" />
              <span className="shrink-0 tabular-nums text-ink-3">{r.k}/{r.n}</span>
              <span className="relative h-1.5 w-16 shrink-0 overflow-hidden rounded-full bg-card-2"><span className="absolute inset-y-0 left-0 rounded-full bg-accent" style={{ width: `${Math.round(r.share * 100)}%` }} /></span>
              <span className="w-10 shrink-0 text-right font-medium tabular-nums text-ink">{Math.round(r.share * 100)}%</span>
            </li>
          ))}
        </ol>
      )}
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
    const m = new Map<number, { gen: number; rows: { d: AgentDecision; i: number; price: number; v: Variant }[]; buys: number; cents: number }>();
    let bought = 0, revenue = 0, lo = Infinity, hi = 0;
    ds.slice(0, n).forEach((d, i) => {
      const v = byId.get(d.variant_id);
      if (!v) return;
      const b = m.get(v.generation) ?? { gen: v.generation, rows: [], buys: 0, cents: 0 };
      b.rows.push({ d, i, price: v.price_cents, v });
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
              {b.rows.map(({ d, i, price, v }) => (
                <span key={i} title={`${d.persona} · ${d.engine ?? "claude"}\n${v.audience} · ${v.product_type} · ${fmtEur(v.price_cents)}\nWording: ${v.pitch}\n${d.buy ? "bought" : "passed"}: ${d.reason}`} className={`h-[9px] w-[9px] rounded-full ${i >= n - 12 && waiting > 0 ? "dot-land" : ""} ${d.buy ? (i % 4 === 0 ? "twinkle" : "") : "bg-[#34343a]"}`} style={d.buy ? { ...shade(price), animationDelay: `${(i * 613) % 5500}ms` } : undefined} />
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
  const [axis, setAxis] = useState<"price" | "audience" | "format">("price");
  const byParam = useMemo(() => (axis === "price" ? null : twinByParam(axis, variants, salesBy, viewsBy, twins, buyerTypes)), [axis, variants, salesBy, viewsBy, twins, buyerTypes]);
  const actual = useCountUp(model && model.visits ? (100 * model.sold) / model.visits : null);
  const said = useCountUp(model && model.visits ? (100 * model.expected) / model.visits : null);
  // The chart is drawn at the box's pixel size, so labels keep their size at any width.
  const box = useRef<HTMLDivElement>(null);
  const hasModel = model != null;
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setSize({ w: Math.round(e.contentRect.width), h: Math.round(e.contentRect.height) }));
    ro.observe(el);
    return () => ro.disconnect();
  }, [hasModel]);
  if (!model) return <div className="grid flex-1 place-items-center text-center text-ink-3">The demand curves appear when an idea is planted.</div>;
  const W = size?.w ?? 0, H = size?.h ?? 0, L = 8, R = 8, T = 10, B = 30;
  const X = (c: number) => L + ((c - model.x0) / (model.x1 - model.x0)) * (W - L - R), Y = (p: number) => H - B - (Math.min(p, model.top) / model.top) * (H - T - B);
  const path = (ys: number[]) => ys.map((y, i) => `${i ? "L" : "M"}${X(model.xs[i]).toFixed(1)} ${Y(y).toFixed(1)}`).join(" ");
  const steps = [0, 0.25, 0.5, 0.75, 1];
  const ticks = steps.map((f) => model.x0 + f * (model.x1 - model.x0));
  const gap = model.visits ? model.sold - model.expected : 0;
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="mb-1 text-lg text-ink-2">
        {model.visits > 0
          ? <>Buyers bought <span className="text-4xl font-semibold tabular-nums tracking-tight text-sale">{Math.round(actual ?? 0)}%</span> of visits · the twin now says <span className="text-4xl font-semibold tabular-nums tracking-tight text-ink">{Math.round(said ?? 0)}%</span></>
          : <><span className="text-4xl font-semibold tabular-nums text-ink">{model.alive}</span> demand curves, no agent-buyer visits yet</>}
      </div>
      {/* Inside the tile's button: spans, not nested buttons, and clicks stay here instead of opening the sheet. */}
      <div className="mb-2 flex items-center gap-1 text-sm" role="radiogroup" aria-label="Market twin view">
        {(["price", "audience", "format"] as const).map((a) => (
          <span key={a} role="radio" aria-checked={axis === a} tabIndex={0}
            onClick={(e) => { e.stopPropagation(); setAxis(a); }}
            onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); e.stopPropagation(); setAxis(a); } }}
            className={`cursor-pointer rounded-full border px-3 py-0.5 ${axis === a ? "border-ink bg-ink text-ground" : "border-hairline text-ink-2 hover:text-ink"}`}>
            by {a}
          </span>
        ))}
      </div>
      <div className="mb-2 text-sm text-ink-3">
        {axis === "price" ? (
          <>
            Each faint line is one candidate demand curve: how the buy rate falls as the price rises. Green dots are what agent buyers did.{" "}
            {model.visits > 0 && Math.abs(gap) / model.visits > 0.03 && <span className="text-ink-2">Dots {gap > 0 ? "above" : "below"} the lines: the twin is predicting too {gap > 0 ? "few" : "many"} sales.</span>}
          </>
        ) : byParam?.modelled ? (
          <>Bars: the twin&apos;s predicted buy rate for the versions with each {axis}, each at its own price. Green dots: what agent buyers did.</>
        ) : (
          <>Observed, not modelled: the twin has no {axis === "audience" ? "audience" : "format"} parameter for this idea, so only what agent buyers did is shown.</>
        )}
      </div>
      <div ref={box} className="relative min-h-[180px] flex-1">
        {axis !== "price" && byParam && <ParamBars bars={byParam.bars} modelled={byParam.modelled} />}
        {axis === "price" && size && W > 40 && H > 60 && (
          <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} className="absolute inset-0 overflow-visible" role="img" aria-label="Market twin demand curves against observed buy rates">
            <defs>
              <clipPath id="fan-clip"><rect x={0} y={T} width={W} height={H - T - B} /></clipPath>
              <linearGradient id="fan-fade-x" x1="0" x2="1" y1="0" y2="0"><stop offset="0" stopColor="#fff" stopOpacity="0" /><stop offset="0.1" stopColor="#fff" /><stop offset="0.88" stopColor="#fff" /><stop offset="1" stopColor="#fff" stopOpacity="0" /></linearGradient>
              <linearGradient id="fan-fade-y" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#fff" stopOpacity="0" /><stop offset="0.14" stopColor="#fff" /><stop offset="1" stopColor="#fff" /></linearGradient>
              <mask id="fan-mask-x" maskUnits="userSpaceOnUse" x={0} y={0} width={W} height={H}><rect width={W} height={H} fill="url(#fan-fade-x)" /></mask>
              <mask id="fan-mask-y" maskUnits="userSpaceOnUse" x={0} y={0} width={W} height={H}><rect width={W} height={H} fill="url(#fan-fade-y)" /></mask>
              <radialGradient id="fan-glow" cx="0.5" cy="0.62" r="0.55"><stop offset="0" stopColor="var(--accent)" stopOpacity="0.1" /><stop offset="1" stopColor="var(--accent)" stopOpacity="0" /></radialGradient>
            </defs>
            <rect width={W} height={H} fill="url(#fan-glow)" />
            <g mask="url(#fan-mask-x)">
              <g mask="url(#fan-mask-y)">
                {steps.map((f) => <line key={f} x1={0} x2={W} y1={Y(f * model.top)} y2={Y(f * model.top)} stroke="var(--hairline)" />)}
                <g clipPath="url(#fan-clip)">
                  {model.curves.map((c, i) => <path key={i} d={path(c.ys)} fill="none" stroke="var(--accent)" strokeWidth="1.25" opacity={0.16} className="fan-line" />)}
                  <path d={path(model.mean)} fill="none" stroke="var(--ink)" strokeWidth="3" strokeLinecap="round" className="fan-line" />
                </g>
              </g>
            </g>
            {steps.slice(1).map((f) => <text key={f} x={L + 2} y={Y(f * model.top) - 5} fill="var(--ink-3)" fontSize="13">{Math.round(100 * f * model.top)}%</text>)}
            <text x={L + 2} y={Y(0) - 5} fill="var(--ink-3)" fontSize="13">0% buy rate</text>
            {ticks.map((c, i) => <text key={i} x={X(c)} y={H - 8} fill="var(--ink-2)" fontSize="13" textAnchor={i === 0 ? "start" : i === ticks.length - 1 ? "end" : "middle"}>€{Math.round(c / 100)}</text>)}
            <g>
              {model.obs.map((o) => (
                <circle key={o.v.id} cx={X(o.v.price_cents)} cy={Y(o.k / o.n)} r={Math.min(11, 3.5 + Math.sqrt(o.n))} fill="var(--sale)" fillOpacity={o.v.status === "live" ? 0.9 : 0.45} stroke="#0b0b0d" strokeWidth="1" className={o.v.status === "live" ? "twinkle" : ""}>
                  <title>{`${versionTitle(o.v)}\n${o.k} of ${o.n} agent buyers bought`}</title>
                </circle>
              ))}
            </g>
          </svg>
        )}
      </div>
      {axis === "price" && <div className="mt-1 line-clamp-1 text-xs text-ink-3">Price along the bottom. White line: the twin&apos;s average. Curves drawn for “{model.base.title}” at each price; bigger dot = more visits.</div>}
    </div>
  );
}

/** One row per audience or format: the twin's predicted buy rate as a bar (when modelled), the observed rate as a dot. */
function ParamBars({ bars, modelled }: { bars: { key: string; label: string; visits: number; buys: number; observed: number; predicted: number | null }[]; modelled: boolean }) {
  if (!bars.length) return <div className="grid h-full place-items-center text-ink-3">No agent-buyer visits yet.</div>;
  const shown = bars.slice(0, 6);
  const max = Math.min(1, Math.max(0.05, ...shown.flatMap((b) => [b.observed, b.predicted ?? 0])) * 1.12);
  const pos = (p: number) => `${Math.min(100, (p / max) * 100)}%`;
  return (
    <div className="flex h-full flex-col justify-center gap-3">
      {shown.map((b) => (
        <div key={b.key} className="grid grid-cols-[minmax(0,9rem)_minmax(0,1fr)_auto] items-center gap-3 text-sm" title={`${b.label}: ${b.buys} of ${b.visits} agent visits bought${b.predicted != null ? ` · twin predicted ${Math.round(100 * b.predicted)}%` : ""}`}>
          <span className="truncate text-ink-2">{b.label}</span>
          <span className="relative h-4 rounded-full bg-card-2">
            {b.predicted != null && <span className="absolute inset-y-0 left-0 rounded-full bg-accent/50" style={{ width: pos(b.predicted) }} />}
            <span className="absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border border-[#0b0b0d] bg-sale" style={{ left: pos(b.observed) }} />
          </span>
          <span className="whitespace-nowrap tabular-nums text-ink-2">
            {b.predicted != null && <>twin {Math.round(100 * b.predicted)}% · </>}seen <span className="text-sale">{Math.round(100 * b.observed)}%</span> <span className="text-ink-3">n={b.visits}</span>
          </span>
        </div>
      ))}
      {bars.length > shown.length && <div className="text-xs text-ink-3">+{bars.length - shown.length} more, fewer visits</div>}
      {!modelled && <div className="text-xs text-ink-3">observed, not modelled</div>}
    </div>
  );
}
