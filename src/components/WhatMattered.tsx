"use client";
// What mattered: for the selected idea, how far each of the four launch parameters moved the agent buy rate.
import { useMemo } from "react";
import type { Variant } from "@/contracts";
import { fmtEur } from "./Label";
import { headline, leverLine, MIN_VISITS, PARAM_COLOR, PARAM_LABEL, PARAMS, pct, truncate, versionTitle, whatMattered, type Param, type Row } from "./whatMattered";

/** Small neutral tag naming a parameter, in that parameter's colour. */
export function AxisTag({ param, className = "" }: { param: Param; className?: string }) {
  return (
    <span className={`inline-flex shrink-0 items-center rounded-full border px-1.5 text-[11px] font-medium leading-[16px] ${className}`} style={{ color: PARAM_COLOR[param], borderColor: `color-mix(in srgb, ${PARAM_COLOR[param]} 45%, transparent)` }} title={`changed the ${PARAM_LABEL[param].toLowerCase()} vs its parent`}>
      {param}
    </span>
  );
}

function ParamRow({ r }: { r: Row }) {
  const max = Math.max(0.01, ...r.cells.map((c) => c.rate ?? 0));
  // Wording without angles: the best and worst pitch lines verbatim; every other parameter lists its values.
  const cells = r.param === "wording" && r.wordingBy === "pitch" && r.cells.length > 2
    ? [r.best ?? r.cells[0], r.worst ?? r.cells[r.cells.length - 1]].filter((c, i, a) => a.indexOf(c) === i)
    : r.cells.slice(0, 5);
  const hidden = r.cells.length - cells.length;
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <div className="flex items-center gap-2">
        <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: PARAM_COLOR[r.param] }} />
        <span className="text-base font-semibold">{PARAM_LABEL[r.param]}</span>
        <span className="text-sm text-ink-3">· {r.cells.length} {r.cells.length === 1 ? "value" : "values"}{r.param === "wording" && r.wordingBy ? ` · by ${r.wordingBy === "angle" ? "angle" : "pitch line"}` : ""}</span>
      </div>
      <div className={`min-h-[40px] text-[15px] leading-snug ${r.spread != null ? "text-ink" : "text-ink-3"}`}>{headline(r)}</div>
      <ul className="flex flex-col gap-1.5">
        {cells.map((c) => (
          <li key={c.key} className={`flex flex-col gap-0.5 ${c.few ? "opacity-50" : ""}`} title={`${c.full}\n${c.buys} of ${c.visits} agent visits bought · ${c.versions} ${c.versions === 1 ? "version" : "versions"}`}>
            <div className="flex items-baseline justify-between gap-2 text-sm">
              <span className={`min-w-0 truncate ${r.param === "wording" && r.wordingBy === "pitch" ? "italic text-ink-2" : "text-ink-2"}`}>{r.param === "wording" && r.wordingBy === "pitch" ? `“${truncate(c.full, 70)}”` : c.label}</span>
              <span className="shrink-0 tabular-nums text-ink-2">{c.rate != null ? pct(c.rate) : "–"} <span className="text-ink-3">· {c.buys}/{c.visits}{c.few ? " · few visits" : ""}</span></span>
            </div>
            <div className="relative h-1.5 overflow-hidden rounded-full bg-card-2">
              <span className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${Math.round(((c.rate ?? 0) / max) * 100)}%`, background: PARAM_COLOR[r.param], opacity: 0.8 }} />
            </div>
          </li>
        ))}
      </ul>
      {hidden > 0 && <div className="text-xs text-ink-3">+{hidden} more {r.param === "wording" ? "pitch lines (best and worst shown)" : "values"}</div>}
    </div>
  );
}

export function WhatMattered({ variants, salesBy, viewsBy }: { variants: Variant[]; salesBy: Map<string, number>; viewsBy: Map<string, number> }) {
  const m = useMemo(() => whatMattered(variants, salesBy, viewsBy), [variants, salesBy, viewsBy]);
  if (!m.visits) return <div className="grid min-h-[120px] place-items-center text-ink-3">Send agent buyers to see which parameter moves the buy rate.</div>;
  const tested = m.oneAxis.filter((x) => x.n > 0);
  return (
    <div className="flex min-w-0 flex-col gap-4">
      <div className="text-xl font-semibold tracking-tight">
        {leverLine(m.ranked)} <span className="text-sm font-normal text-ink-3">{m.buys} of {m.visits} agent visits bought, across {variants.filter((v) => (viewsBy.get(v.id) ?? 0) > 0).length} versions</span>
      </div>
      <div className="grid grid-cols-1 gap-x-8 gap-y-6 md:grid-cols-2 xl:grid-cols-4">
        {PARAMS.map((p) => <ParamRow key={p} r={m.rows.find((r) => r.param === p)!} />)}
      </div>
      <div className="flex flex-col gap-1 border-t border-hairline pt-3 text-sm">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-ink-2">
          <span className="font-medium text-ink">Parent → child, one parameter changed:</span>
          {tested.length
            ? tested.map((x) => <span key={x.param} className="flex items-center gap-1.5"><AxisTag param={x.param} /> <span className="tabular-nums">{x.improved} of {x.n} beat their parent</span></span>)
            : <span className="text-ink-3">no one-axis pairs with {MIN_VISITS}+ visits on both sides yet</span>}
        </div>
        <div className="text-ink-3">Versions differ in more than one way and winners get more visits, so these are indications, not controlled tests, except for the parent → child one-parameter comparisons. Greyed: fewer than {MIN_VISITS} visits.</div>
      </div>
    </div>
  );
}

/** Compact four-part label: audience · format · price, wording on hover. The audience gives way first when space is short. */
export function VersionLabel({ v, className = "", priceClass = "" }: { v: Variant; className?: string; priceClass?: string }) {
  return (
    <span className={`flex min-w-0 items-baseline gap-1 ${className}`} title={versionTitle(v)}>
      <span className="min-w-0 truncate">{v.audience}</span>
      <span className="shrink-0 text-ink-3">·</span>
      <span className="shrink-0">{v.product_type}</span>
      <span className="shrink-0 text-ink-3">·</span>
      <span className={`shrink-0 tabular-nums ${priceClass}`}>{fmtEur(v.price_cents)}</span>
    </span>
  );
}
