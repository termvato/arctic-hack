"use client";
import { useMemo } from "react";
import QRCode from "qrcode";
import { AnimatePresence, motion } from "motion/react";
import { POP, SPRING } from "./springs";
import type { Variant } from "@/contracts";
import { fmtEur, fmtPct, Label } from "./Label";
import type { Rates } from "./market";
import { formatOf, versionTitle } from "./whatMattered";

/** QR as SVG with the standard 4-module quiet zone. */
function Qr({ text, size = 62 }: { text: string; size?: number }) {
  const { path, n } = useMemo(() => {
    const m = QRCode.create(text, { errorCorrectionLevel: "M" }).modules;
    let d = "";
    for (let r = 0; r < m.size; r++) for (let c = 0; c < m.size; c++) if (m.get(r, c)) d += `M${c + 4},${r + 4}h1v1h-1z`;
    return { path: d, n: m.size + 8 };
  }, [text]);
  return (
    <svg width={size} height={size} viewBox={`0 0 ${n} ${n}`} shapeRendering="crispEdges" className="shrink-0 rounded-md bg-white p-0.5">
      <path d={path} fill="#000" />
    </svg>
  );
}

/** Simulated (white dot, modelled) vs real (grey dot, measured) buy rate on one hairline track. */
function RateTrack({ r, max }: { r: Rates | undefined; max: number }) {
  const pos = (p: number) => `${Math.min(100, (p / max) * 100)}%`;
  return (
    <div className="flex items-center gap-3">
      <div className="relative h-3 flex-1">
        <div className="absolute inset-x-0 top-1/2 h-px bg-hairline" />
        {r?.sim != null && <span title={`simulated buy rate ${fmtPct(r.sim)} (modelled, ${r.simViews} sim views)`} className="absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border border-ink-3 bg-card" style={{ left: pos(r.sim) }} />}
        {r?.real != null && <span title={`real buy rate ${fmtPct(r.real)} (measured, ${r.sales}/${r.realViews})`} className="absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[var(--ink-2)]" style={{ left: pos(r.real) }} />}
      </div>
      <div className="flex shrink-0 gap-3 text-xs text-ink-2 tabular-nums">
        <span title="simulated buy rate (modelled)">○ {r?.sim != null ? fmtPct(r.sim) : "–"}</span>
        <span title="real buy rate (measured)">● {r?.real != null ? fmtPct(r.real) : "–"}</span>
      </div>
    </div>
  );
}

export function LiveCards({ variants, salesBy, viewsBy, rates }: { variants: Variant[]; salesBy: Map<string, number>; viewsBy: Map<string, number>; rates: Rates[] }) {
  const live = variants.filter((v) => v.status === "live").sort((a, b) => b.generation - a.generation || (salesBy.get(b.id) ?? 0) - (salesBy.get(a.id) ?? 0));
  const byId = new Map(rates.map((r) => [r.variant_id, r]));
  const max = Math.max(0.05, ...rates.flatMap((r) => [r.sim ?? 0, r.real ?? 0])) * 1.15;
  if (!live.length) return <div className="py-8 text-ink-3">Nothing live.</div>;
  return (
    <div className="flex flex-col">
      <AnimatePresence initial={true} mode="popLayout">
      {live.map((v, i) => {
        const sales = salesBy.get(v.id) ?? 0;
        const views = viewsBy.get(v.id) ?? 0;
        return (
          <motion.div
            key={v.id}
            layout
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0, transition: { ...SPRING, delay: i * 0.06 } }}
            exit={{ opacity: 0, scale: 0.97, transition: SPRING }}
            transition={SPRING}
            className="flex gap-4 border-b border-hairline py-2 last:border-b-0"
          >
            {v.checkout_url ? (
              <a href={v.checkout_url} target="_blank" rel="noreferrer">
                <Qr text={v.checkout_url} />
              </a>
            ) : (
              <div className="grid h-[62px] w-[62px] shrink-0 place-items-center bg-card-2 text-sm text-ink-3">no link</div>
            )}
            <div className="flex min-w-0 flex-1 flex-col justify-between gap-0.5">
              <div className="flex items-center gap-2 text-[15px] font-medium leading-snug" title={versionTitle(v)}>
                <span className="ping h-2 w-2 shrink-0 rounded-full bg-accent" />
                <span className="truncate">{v.title}</span>
              </div>
              <div className="flex items-baseline justify-between gap-3">
                <span className="flex min-w-0 items-baseline gap-1.5 text-[15px] text-ink-2" title={versionTitle(v)}>
                  <span className="min-w-0 truncate">for {v.audience}</span>
                  <span className="min-w-0 truncate">· {formatOf(v)} ·</span>
                  <span className="shrink-0 font-medium tabular-nums text-ink">{fmtEur(v.price_cents)}<Label kind="set" /></span>
                </span>
                <span className="whitespace-nowrap text-sm text-ink-2">
                  <motion.span key={sales} initial={sales ? { scale: 0.6, opacity: 0 } : false} animate={{ scale: 1, opacity: 1 }} transition={POP} className={`inline-block ${sales ? "font-medium text-sale" : ""}`}>{sales} sold</motion.span> / {views} seen
                  <Label kind="measured" />
                </span>
              </div>
              <RateTrack r={byId.get(v.id)} max={max} />
            </div>
          </motion.div>
        );
      })}
      </AnimatePresence>
    </div>
  );
}
