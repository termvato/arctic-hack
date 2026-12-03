"use client";
// Agent buyers split by the model that played them: each model is its own customer, and they do not have to agree on
// what to buy or at what price. Every number is counted from this idea's agent-buyer decisions.
import { useMemo } from "react";
import type { AgentDecision } from "@/buyers/agent";
import type { Variant } from "@/contracts";
import type { Engine } from "@/llm";
import { fmtEur } from "./Label";

export const MODELS: { engine: Engine; label: string }[] = [
  { engine: "claude", label: "Claude" },
  { engine: "deepseek", label: "DeepSeek" },
  { engine: "kimi", label: "Kimi" },
  { engine: "glm", label: "GLM" },
];
/** A model needs this many visits before its best price counts in the headline. */
export const MIN_COMPARE = 5;
/** A grid cell with fewer visits is greyed out. */
export const MIN_CELL = 3;

export type Best = { variant: Variant; n: number; k: number; perVisit: number };
export type ModelRow = { engine: Engine; label: string; visits: number; bought: number; rate: number | null; perVisit: number | null; best: Best | null };
export type Band = { lo: number; hi: number; label: string };
export type Cell = { n: number; k: number; rate: number | null; few: boolean };
export type ByModelData = { models: ModelRow[]; bands: Band[]; cells: Cell[][]; headline: string };

/** Up to 6 prices each get a column; more are split into 5 bands of neighbouring prices. */
export function priceBands(prices: number[]): Band[] {
  const ps = [...new Set(prices)].sort((a, b) => a - b);
  const groups = ps.length <= 6 ? ps.map((p) => [p]) : Array.from({ length: 5 }, (_, i) => ps.slice(Math.round((i * ps.length) / 5), Math.round(((i + 1) * ps.length) / 5)));
  return groups.map((g) => ({ lo: g[0], hi: g.at(-1)!, label: g.length === 1 ? fmtEur(g[0]) : `${fmtEur(g[0])}–${fmtEur(g.at(-1)!)}` }));
}

/** Per-model visits, buys, buy rate, revenue per visit (price of what it chose to buy, per visit) and its best-earning
 * version; a price-by-model grid; and a headline on whether models with enough visits pick the same price. */
export function byModel(decisions: AgentDecision[], variants: Variant[]): ByModelData {
  const byId = new Map(variants.map((v) => [v.id, v]));
  const rows = decisions.filter((d) => !d.reason.startsWith("error:") && byId.has(d.variant_id)).map((d) => ({ engine: d.engine ?? "claude", v: byId.get(d.variant_id)!, buy: d.buy }));
  const bands = priceBands(rows.map((r) => r.v.price_cents));
  const models = MODELS.map(({ engine, label }): ModelRow => {
    const mine = rows.filter((r) => r.engine === engine);
    const bought = mine.filter((r) => r.buy).length;
    const cents = mine.reduce((a, r) => a + (r.buy ? r.v.price_cents : 0), 0);
    const per = new Map<string, Best>();
    for (const r of mine) {
      const b = per.get(r.v.id) ?? { variant: r.v, n: 0, k: 0, perVisit: 0 };
      b.n++;
      if (r.buy) b.k++;
      b.perVisit = (b.variant.price_cents * b.k) / b.n;
      per.set(r.v.id, b);
    }
    const best = [...per.values()].filter((b) => b.k > 0).sort((a, b) => b.perVisit - a.perVisit || b.n - a.n || a.variant.price_cents - b.variant.price_cents)[0] ?? null;
    return { engine, label, visits: mine.length, bought, rate: mine.length ? bought / mine.length : null, perVisit: mine.length ? cents / mine.length : null, best };
  });
  const cells = MODELS.map(({ engine }) =>
    bands.map((b) => {
      const inBand = rows.filter((r) => r.engine === engine && r.v.price_cents >= b.lo && r.v.price_cents <= b.hi);
      const k = inBand.filter((r) => r.buy).length;
      return { n: inBand.length, k, rate: inBand.length ? k / inBand.length : null, few: inBand.length < MIN_CELL };
    }),
  );
  return { models, bands, cells, headline: headline(models) };
}

function headline(models: ModelRow[]): string {
  const ready = models.filter((m) => m.visits >= MIN_COMPARE && m.best);
  if (ready.length < 2) return `Not enough visits to compare models yet (${MIN_COMPARE} per model)`;
  const byPrice = [...ready].sort((a, b) => b.best!.variant.price_cents - a.best!.variant.price_cents || b.visits - a.visits);
  const hi = byPrice[0], lo = byPrice.at(-1)!;
  if (hi.best!.variant.price_cents !== lo.best!.variant.price_cents) return `Models disagree: ${hi.label} buys at ${fmtEur(hi.best!.variant.price_cents)}, ${lo.label} stops at ${fmtEur(lo.best!.variant.price_cents)}`;
  const same = ready.every((m) => m.best!.variant.id === hi.best!.variant.id);
  return `Models agree so far on ${same ? `“${hi.best!.variant.title}” at ` : ""}${fmtEur(hi.best!.variant.price_cents)}`;
}

export function ByModel({ decisions, variants }: { decisions: AgentDecision[]; variants: Variant[] }) {
  const data = useMemo(() => byModel(decisions, variants), [decisions, variants]);
  const top = Math.max(0, ...data.cells.flat().filter((c) => !c.few).map((c) => c.rate ?? 0));
  if (!data.models.some((m) => m.visits)) return <div className="grid flex-1 place-items-center py-6 text-center text-ink-3">No agent-buyer visits yet. Each model&apos;s choices appear here.</div>;
  return (
    <div className="flex min-h-0 flex-col">
      <div className="mb-3 text-xl font-semibold tracking-tight">{data.headline}</div>
      <div className="grid grid-cols-1 gap-x-10 gap-y-4 xl:grid-cols-[minmax(0,11fr)_minmax(0,9fr)]">
        <table className="w-full text-left text-sm tabular-nums">
          <thead className="text-xs text-ink-3">
            <tr>
              <th className="pb-1 font-medium">Model</th>
              <th className="pb-1 text-right font-medium">Visits</th>
              <th className="pb-1 text-right font-medium">Bought</th>
              <th className="pb-1 pl-4 font-medium">Buy rate</th>
              <th className="pb-1 text-right font-medium" title="Price of what it chose to buy, per visit">€ per visit</th>
              <th className="pb-1 pl-4 font-medium">Best-earning version so far</th>
            </tr>
          </thead>
          <tbody>
            {data.models.map((m) => (
              <tr key={m.engine} className="border-t border-hairline">
                <td className="py-1.5 font-medium text-ink">{m.label}</td>
                <td className="py-1.5 text-right text-ink-2">{m.visits}</td>
                <td className="py-1.5 text-right text-sale">{m.bought}</td>
                <td className="py-1.5 pl-4">
                  <span className="flex items-center gap-2">
                    <span className="relative h-1.5 w-16 shrink-0 overflow-hidden rounded-full bg-card-2"><span className="absolute inset-y-0 left-0 rounded-full bg-sale" style={{ width: `${Math.round((m.rate ?? 0) * 100)}%` }} /></span>
                    <span className="w-9 text-right text-ink-2">{m.rate == null ? "–" : `${Math.round(m.rate * 100)}%`}</span>
                  </span>
                </td>
                <td className="py-1.5 text-right text-ink">{m.perVisit == null ? "–" : `€${(m.perVisit / 100).toFixed(2)}`}</td>
                <td className="max-w-0 py-1.5 pl-4">
                  {m.best ? <span className="block truncate text-ink-2" title={`${m.best.variant.title}\n${m.best.k} of ${m.best.n} visits bought`}><span className="font-medium text-ink">{fmtEur(m.best.variant.price_cents)}</span> · {m.best.variant.title}</span> : <span className="text-ink-3">{m.visits ? "nothing bought yet" : "no visits yet"}</span>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="min-w-0">
          <div className="mb-1 text-xs text-ink-3">Buy rate by price · visits in brackets · greener = higher</div>
          <div className="grid gap-[3px] text-xs tabular-nums" style={{ gridTemplateColumns: `4.5rem repeat(${data.bands.length}, minmax(0, 1fr))` }}>
            <span />
            {data.bands.map((b) => <span key={b.label} className="truncate pb-0.5 text-center text-ink-3">{b.label}</span>)}
            {data.models.map((m, i) => [
              <span key={m.engine} className="self-center text-ink-2">{m.label}</span>,
              ...data.cells[i].map((c, j) => {
                const t = top > 0 && c.rate != null ? c.rate / top : 0;
                return (
                  <span key={`${m.engine}-${j}`} title={`${m.label} · ${data.bands[j].label}: ${c.k} of ${c.n} bought${c.few ? " (few visits)" : ""}`}
                    className={`flex h-9 flex-col items-center justify-center rounded-md leading-tight ${c.few ? "bg-card-2 text-ink-3" : "text-ink"}`}
                    style={c.few ? undefined : { background: `color-mix(in srgb, var(--sale) ${Math.round(12 + 68 * t)}%, #0c2a16)` }}>
                    {c.few ? <>{c.n ? `${Math.round((c.rate ?? 0) * 100)}% (${c.n})` : "–"}<span className="text-[10px]">few visits</span></> : `${Math.round((c.rate ?? 0) * 100)}% (${c.n})`}
                  </span>
                );
              }),
            ])}
          </div>
        </div>
      </div>
    </div>
  );
}
