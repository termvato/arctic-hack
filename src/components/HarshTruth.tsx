"use client";
// "Harsh truth": the human-market verdict for the selected idea, from research and recorded data only (no agent buyers).
// Everything shown is either a retrieved page (with its link), a count over those pages, or a number whose source is
// named. Method and backtest: docs/HARSH_TRUTH.md. Data: GET /api/evidence (src/evidence).
import { useEffect, useState } from "react";
import { Tile } from "./Tile";
import { STANCES, STANCE_LABEL, type Evidence, type Stance } from "@/evidence/types";

const COLOR: Record<Stance, string> = { wants: "var(--sale)", complains: "#ffd60a", served: "var(--accent)", hostile: "var(--death)", irrelevant: "#3a3a40" };
const CLASS_COLOR = { weak: "var(--death)", unclear: "var(--ink-2)", chance: "var(--sale)" } as const;
const money = (cents: number) => `€${Math.round(cents / 100).toLocaleString("en-US")}`;
const num = (x: number) => (x >= 10 ? x.toFixed(0) : x.toFixed(1));

type Load = { for: string; evidence: Evidence | null; error: string | null };

export function HarshTruth({ treeId, className = "", i = 0 }: { treeId: string | null; className?: string; i?: number }) {
  const [got, setGot] = useState<Load | null>(null);
  useEffect(() => {
    if (!treeId) return;
    let stop = false;
    fetch(`/api/evidence?tree_id=${encodeURIComponent(treeId)}`)
      .then((r) => r.json() as Promise<{ ok: boolean; evidence?: Evidence; error?: string }>)
      .then((j) => !stop && setGot({ for: treeId, evidence: j.ok ? j.evidence ?? null : null, error: j.ok ? null : j.error ?? "failed" }))
      .catch((e) => !stop && setGot({ for: treeId, evidence: null, error: String(e) }));
    return () => {
      stop = true;
    };
  }, [treeId]);

  const title = "Harsh truth · human market, modelled from research and recorded data";
  const cur = got && got.for === treeId ? got : null;
  if (!treeId) return null;
  if (!cur || !cur.evidence)
    return (
      <Tile className={className} title={title} i={i}>
        <div className="flex min-h-[120px] items-center text-sm text-ink-3">{cur?.error ? `No verdict: ${cur.error}` : "Reading what people say about this on the live web (Keenable)…"}</div>
      </Tile>
    );

  const ev = cur.evidence, v = ev.verdict, s = ev.sentiment, b = ev.backtest;
  const quotes = [...ev.items.filter((it) => it.quote && it.stance !== "served"), ...ev.items.filter((it) => it.quote && it.stance === "served")].slice(0, 3);
  const prices = [...ev.competitor].sort((a, c) => a.cents - c.cents).slice(0, 8);
  const maxCents = Math.max(ev.price_cents, ...prices.map((p) => p.cents));
  const [word, ...rest] = v.line.split(": ");
  const weakRec = b.record.weak, chanceRec = b.record.chance;

  return (
    <Tile className={className} title={title} i={i}>
      {ev.origin === "recorded" && (
        <div className="mb-3 rounded-lg border border-hairline px-3 py-2 text-xs text-ink-3">Recorded example (fixture mode): research for “{ev.idea}”, not for the idea on screen. In live mode this is researched for your idea.</div>
      )}
      <div className="grid grid-cols-12 gap-x-8 gap-y-5">
        <div data-tour="harsh" className="col-span-12 lg:col-span-5">
          <div className="text-3xl font-semibold leading-tight tracking-tight" style={{ color: CLASS_COLOR[v.cls] }}>{word}</div>
          <div className="mt-1 text-base leading-snug text-ink-2">{rest.join(": ")}</div>
          <div className="mt-1 text-xs text-ink-3">The class comes from the market twin&apos;s score on this research, cut where the {b.n} backtested launches split into thirds. The evidence explains it; it does not set it.</div>
          <div className="mt-4 flex items-baseline gap-2">
            <span className="text-5xl font-semibold tabular-nums tracking-tight text-ink">{num(v.per_1000.sales)}</span>
            <span className="text-sm text-ink-2">sales per 1,000 visitors · likely {num(v.per_1000.lo)} to {num(v.per_1000.hi)}</span>
          </div>
          <div className="mt-1 text-sm text-ink-2">
            {money(v.per_1000.revenue_cents)} per 1,000 visitors at {money(ev.price_cents)} · likely {money(v.per_1000.revenue_lo_cents)} to {money(v.per_1000.revenue_hi_cents)}
          </div>
          <div className="mt-2 text-xs leading-relaxed text-ink-3">
            Modelled, not measured. Level: {v.base.source}, {(v.base.rate * 100).toFixed(2)}% (cited).
            {v.competitor_median_cents ? ` Price: recorded price response against the median of ${ev.competitor.length} competing prices (×${v.price_factor.toFixed(2)}).` : " No price adjustment: fewer than 5 competing prices found."}
            {b.use_evidence ? " Sentiment moves the number within the bound fitted on the backtest." : " Sentiment does not move the number: in the backtest it did not improve the prediction."}
            {!v.in_range && " The price is outside the launches we backtested, so no class is given."}
          </div>
        </div>

        <div className="col-span-12 lg:col-span-7">
          <div className="mb-1 flex items-baseline justify-between text-sm">
            <span className="text-ink-2">What {s.relevant} relevant pages say{ev.as_of ? "" : " today"} · {s.n} read</span>
            {!s.enough && <span className="text-ink-3">not enough evidence for a score</span>}
          </div>
          <div className="flex h-3 w-full overflow-hidden rounded-full bg-card-2">
            {STANCES.filter((st) => st !== "irrelevant" && s.counts[st] > 0).map((st) => (
              <div key={st} title={`${s.counts[st]} ${STANCE_LABEL[st]}`} style={{ width: `${(s.counts[st] / Math.max(1, s.relevant)) * 100}%`, background: COLOR[st] }} />
            ))}
          </div>
          <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-3">
            {STANCES.filter((st) => st !== "irrelevant").map((st) => (
              <span key={st} className="flex items-center gap-1.5">
                <span className="inline-block h-2 w-2 rounded-full" style={{ background: COLOR[st] }} />
                <span className="tabular-nums text-ink-2">{s.counts[st]}</span> {STANCE_LABEL[st]}
              </span>
            ))}
          </div>

          <div className="mt-4 space-y-2">
            {quotes.map((q) => (
              <a key={q.url} href={q.url} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()} className="block rounded-lg border border-hairline px-3 py-2 text-sm transition-colors hover:border-[#3a3a40]">
                <span className="text-ink">“{q.quote}”</span>
                <span className="mt-0.5 block text-xs text-ink-3">
                  <span style={{ color: COLOR[q.stance] }}>{STANCE_LABEL[q.stance]}</span> · {q.source}{q.date ? ` · ${q.date.slice(0, 10)}` : ""} ↗
                </span>
              </a>
            ))}
            {quotes.length === 0 && <div className="text-sm text-ink-3">No quotable page found.</div>}
          </div>
        </div>

        <div className="col-span-12 lg:col-span-5">
          <div className="mb-1 text-sm text-ink-2">Why it could fail</div>
          <ul className="space-y-1.5 text-sm text-ink">
            {v.fail.map((r) => (
              <li key={r.text}>
                {r.text}{" "}
                {r.url && <a href={r.url} target="_blank" rel="noreferrer" className="text-ink-3 underline decoration-dotted hover:text-ink-2">{r.quote ? `“${r.quote.slice(0, 70)}${r.quote.length > 70 ? "…" : ""}”` : "source"} ↗</a>}
              </li>
            ))}
            {v.fail.length === 0 && <li className="text-ink-3">Nothing in the evidence argues against it.</li>}
          </ul>
          <div className="mb-1 mt-3 text-sm text-ink-2">Strongest reason it could work</div>
          <div className="text-sm text-ink">
            {v.work ? (
              <>
                {v.work.text}{" "}
                {v.work.url && <a href={v.work.url} target="_blank" rel="noreferrer" className="text-ink-3 underline decoration-dotted hover:text-ink-2">{v.work.quote ? `“${v.work.quote.slice(0, 70)}${v.work.quote.length > 70 ? "…" : ""}”` : "source"} ↗</a>}
              </>
            ) : (
              <span className="text-ink-3">None found: nobody in the evidence asks for this or complains about what exists.</span>
            )}
          </div>
        </div>

        <div className="col-span-12 lg:col-span-7">
          <div className="mb-1 text-sm text-ink-2">Competing prices found against yours · as quoted on the page, currencies not converted</div>
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs">
              <span className="w-40 shrink-0 truncate text-ink">Yours</span>
              <span className="h-2 rounded-full bg-ink" style={{ width: `${Math.max(2, (ev.price_cents / maxCents) * 55)}%` }} />
              <span className="tabular-nums text-ink">{(ev.price_cents / 100).toFixed(2)}</span>
            </div>
            {prices.map((p) => (
              <a key={p.url} href={p.url} target="_blank" rel="noreferrer" className="flex items-center gap-2 text-xs text-ink-3 hover:text-ink-2" title={p.quote}>
                <span className="w-40 shrink-0 truncate">{p.source} ↗</span>
                <span className="h-2 rounded-full" style={{ width: `${Math.max(2, (p.cents / maxCents) * 55)}%`, background: p.cents < ev.price_cents ? "var(--death)" : "var(--accent)" }} />
                <span className="truncate tabular-nums">{p.quote.slice(0, 40)}</span>
              </a>
            ))}
            {prices.length === 0 && <div className="text-xs text-ink-3">No competing price found in the pages read.</div>}
          </div>
        </div>
      </div>

      <div className="mt-4 border-t border-hairline pt-3 text-xs leading-relaxed text-ink-3">
        How often this has been right (measured, blind backtest on {b.n} recorded launches, information dated before each launch only):{" "}
        of {weakRec.n} called “likely weak”, {weakRec.weak} were weak and {weakRec.strong} strong; of {chanceRec.n} called “has a chance”, {chanceRec.strong} were strong and {chanceRec.weak} weak.
        Rank correlation with what happened, leave-one-out: market twin {b.loo.world.toFixed(2)}, sentiment and price signals alone {b.loo.evidence.toFixed(2)}, both {b.loo.both.toFixed(2)}, price alone {b.loo.price.toFixed(2)}. {b.n} launches is few: read these as rough.
      </div>
    </Tile>
  );
}
