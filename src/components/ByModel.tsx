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
/** A model needs this many visits on a version before it is compared with another model on that version. */
export const MIN_COMPARE = 5;
/** A grid cell with fewer visits is greyed out. */
export const MIN_CELL = 5;
/** The grid shows this many of the most-visited versions. */
export const MAX_VERSIONS = 5;

export type Best = { variant: Variant; n: number; k: number; perVisit: number };
export type ModelRow = { engine: Engine; label: string; visits: number; bought: number; rate: number | null; perVisit: number | null; best: Best | null };
export type Cell = { n: number; k: number; rate: number | null; few: boolean };
export type PricePoint = { price_cents: number; n: number; k: number; rate: number };
export type SameListing = { title: string; prices: PricePoint[] };
export type ByModelData = { models: ModelRow[]; versions: Variant[]; cells: Cell[][]; sameListing: SameListing[]; headline: string };

type Row = { engine: Engine; v: Variant; buy: boolean };

const cell = (rs: Row[]): Cell => {
  const k = rs.filter((r) => r.buy).length;
  return { n: rs.length, k, rate: rs.length ? k / rs.length : null, few: rs.length < MIN_CELL };
};

/** Per-model visits, buys, buy rate, revenue per visit and best-earning version; a model x version grid over the most-visited
 * versions; listings tested at more than one price (pooled over models); and a headline comparing models on one version. */
export function byModel(decisions: AgentDecision[], variants: Variant[]): ByModelData {
  const byId = new Map(variants.map((v) => [v.id, v]));
  const rows: Row[] = decisions.filter((d) => !d.reason.startsWith("error:") && byId.has(d.variant_id)).map((d) => ({ engine: d.engine ?? "claude", v: byId.get(d.variant_id)!, buy: d.buy }));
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
  const visits = new Map<string, number>();
  for (const r of rows) visits.set(r.v.id, (visits.get(r.v.id) ?? 0) + 1);
  const versions = [...visits].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, MAX_VERSIONS).map(([id]) => byId.get(id)!).sort((a, b) => a.price_cents - b.price_cents || a.id.localeCompare(b.id));
  const cells = MODELS.map(({ engine }) => versions.map((v) => cell(rows.filter((r) => r.engine === engine && r.v.id === v.id))));
  return { models, versions, cells, sameListing: sameListing(rows), headline: headline(rows) };
}

/** Listings whose exact title was tested at two or more prices: the only rows here that read as a price curve. */
function sameListing(rows: Row[]): SameListing[] {
  const byTitle = new Map<string, Map<number, Row[]>>();
  for (const r of rows) {
    const t = byTitle.get(r.v.title) ?? new Map<number, Row[]>();
    t.set(r.v.price_cents, [...(t.get(r.v.price_cents) ?? []), r]);
    byTitle.set(r.v.title, t);
  }
  return [...byTitle]
    .filter(([, ps]) => ps.size >= 2)
    .map(([title, ps]) => ({ title, prices: [...ps].sort((a, b) => a[0] - b[0]).map(([price_cents, rs]) => { const k = rs.filter((r) => r.buy).length; return { price_cents, n: rs.length, k, rate: k / rs.length }; }) }))
    .sort((a, b) => b.prices.reduce((s, p) => s + p.n, 0) - a.prices.reduce((s, p) => s + p.n, 0) || a.title.localeCompare(b.title));
}

/** Compares models only on one version that at least two models visited 5+ times each. A model "buys" a version when it
 * bought on most of its visits; models disagree when one buys and another passes on the same version. */
function headline(rows: Row[]): string {
  const pairs = new Map<string, { v: Variant; ms: { label: string; n: number; k: number }[] }>();
  for (const { engine, label } of MODELS) {
    const mine = new Map<string, Row[]>();
    for (const r of rows) if (r.engine === engine) mine.set(r.v.id, [...(mine.get(r.v.id) ?? []), r]);
    for (const [id, rs] of mine) {
      if (rs.length < MIN_COMPARE) continue;
      const p = pairs.get(id) ?? { v: rs[0].v, ms: [] };
      p.ms.push({ label, n: rs.length, k: rs.filter((r) => r.buy).length });
      pairs.set(id, p);
    }
  }
  const paired = [...pairs.values()].filter((p) => p.ms.length >= 2).map((p) => ({ ...p, n: p.ms.reduce((s, m) => s + m.n, 0), ms: [...p.ms].sort((a, b) => b.k / b.n - a.k / a.n) }));
  if (!paired.length) return "Not enough paired visits to compare models yet";
  const split = paired.filter((p) => p.ms[0].k * 2 > p.ms[0].n && p.ms.at(-1)!.k * 2 <= p.ms.at(-1)!.n).sort((a, b) => b.n - a.n)[0];
  const at = (v: Variant) => `“${v.title}” at ${fmtEur(v.price_cents)}`;
  if (split) {
    const hi = split.ms[0], lo = split.ms.at(-1)!;
    return `Models disagree on ${at(split.v)}: ${hi.label} bought ${hi.k} of ${hi.n}, ${lo.label} ${lo.k} of ${lo.n}`;
  }
  const top = [...paired].sort((a, b) => b.n - a.n)[0];
  return `Models agree so far on ${at(top.v)}`;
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
          <div className="mb-1 text-xs text-ink-3">Buy rate by version · visits in brackets · greener = higher</div>
          <div className="grid gap-[3px] text-xs tabular-nums" style={{ gridTemplateColumns: `4.5rem repeat(${data.versions.length}, minmax(0, 1fr))` }}>
            <span />
            {data.versions.map((v) => (
              <span key={v.id} className="min-w-0 pb-0.5 text-center leading-tight text-ink-3" title={v.title}>
                <span className="block truncate">{v.title}</span>
                <span className="font-medium text-ink-2">{fmtEur(v.price_cents)}</span>
              </span>
            ))}
            {data.models.map((m, i) => [
              <span key={m.engine} className="self-center text-ink-2">{m.label}</span>,
              ...data.cells[i].map((c, j) => {
                const t = top > 0 && c.rate != null ? c.rate / top : 0;
                return (
                  <span key={`${m.engine}-${j}`} title={`${m.label} · ${data.versions[j].title} at ${fmtEur(data.versions[j].price_cents)}: ${c.k} of ${c.n} bought${c.few ? " (few visits)" : ""}`}
                    className={`flex h-9 flex-col items-center justify-center rounded-md leading-tight ${c.few ? "bg-card-2 text-ink-3" : "text-ink"}`}
                    style={c.few ? undefined : { background: `color-mix(in srgb, var(--sale) ${Math.round(12 + 68 * t)}%, #0c2a16)` }}>
                    {c.few ? <>{c.n ? `${Math.round((c.rate ?? 0) * 100)}% (${c.n})` : "–"}<span className="text-[10px]">few visits</span></> : `${Math.round((c.rate ?? 0) * 100)}% (${c.n})`}
                  </span>
                );
              }),
            ])}
          </div>
          <div className="mt-1.5 text-xs text-ink-3">Different versions, not one product at different prices. Versions that sell get more visits.</div>
          {data.sameListing.length ? (
            <div className="mt-2 border-t border-hairline pt-1.5 text-xs tabular-nums">
              <div className="mb-0.5 text-ink-3">Same listing, different prices · all models pooled</div>
              {data.sameListing.map((l) => (
                <div key={l.title} className="flex min-w-0 items-baseline gap-3 py-0.5">
                  <span className="min-w-0 flex-1 truncate text-ink-2" title={l.title}>{l.title}</span>
                  {l.prices.map((p) => (
                    <span key={p.price_cents} className={`shrink-0 ${p.n < MIN_CELL ? "text-ink-3" : "text-ink"}`} title={`${p.k} of ${p.n} bought${p.n < MIN_CELL ? " (few visits)" : ""}`}>
                      {fmtEur(p.price_cents)}: {Math.round(p.rate * 100)}% ({p.n})
                    </span>
                  ))}
                </div>
              ))}
            </div>
          ) : (
            <div className="mt-2 text-xs text-ink-3">No listing has been tested at more than one price yet, so this is not a price curve.</div>
          )}
        </div>
      </div>
    </div>
  );
}
