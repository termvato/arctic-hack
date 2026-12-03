"use client";
// "Harsh truth": the human-market verdict for the selected idea, from research and recorded data only (no agent buyers).
// Everything shown is either a retrieved page (with its link), a count over those pages, or a number whose source is
// named. Method and backtest: docs/HARSH_TRUTH.md. Data: GET /api/evidence (src/evidence).
import { useEffect, useState } from "react";
import { Tile } from "./Tile";
import { STANCES, STANCE_LABEL, type Evidence, type Stance } from "@/evidence/types";

const COLOR: Record<Stance, string> = { wants: "var(--sale)", complains: "#ffd60a", served: "var(--accent)", hostile: "var(--death)", irrelevant: "#3a3a40" };
const CLASS_COLOR = { weak: "var(--death)", unclear: "var(--ink-2)", chance: "var(--sale)" } as const;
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
  const quotes = [...ev.items.filter((it) => it.quote && it.stance !== "served"), ...ev.items.filter((it) => it.quote && it.stance === "served")].slice(0, 2);
  const [word, ...rest] = v.line.split(": ");

  return (
    <Tile className={className} title={title} i={i}>
      {ev.origin === "recorded" && (
        <div className="mb-3 text-xs text-ink-3" title={`Research for "${ev.idea}". In live mode this is researched for your idea.`}>Fixture mode: recorded research for another idea.</div>
      )}
      <div className="grid grid-cols-12 gap-x-8 gap-y-5">
        <div data-tour="harsh" className="col-span-12 lg:col-span-5">
          <div className="text-3xl font-semibold leading-tight tracking-tight" style={{ color: CLASS_COLOR[v.cls] }}>{word}</div>
          <div className="mt-1 text-base leading-snug text-ink-2">{rest.join(": ")}</div>
          <div className="mt-4 flex items-baseline gap-2" title={`Modelled, not measured. Level: ${v.base.source}, ${(v.base.rate * 100).toFixed(2)}% (cited). ${v.competitor_median_cents ? `Price: against the median of ${ev.competitor.length} competing prices (×${v.price_factor.toFixed(2)}).` : "No price adjustment: fewer than 5 competing prices found."} The class comes from the market twin's score, cut where ${b.n} backtested launches split into thirds.`}>
            <span className="text-5xl font-semibold tabular-nums tracking-tight text-ink">{num(v.per_1000.sales)}</span>
            <span className="text-sm text-ink-2">sales per 1,000 visitors · likely {num(v.per_1000.lo)} to {num(v.per_1000.hi)} · modelled</span>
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

      </div>

    </Tile>
  );
}
