"use client";
import { motion } from "motion/react";
import { useState } from "react";
import type { Variant } from "@/contracts";
import { fmtEur } from "./Label";
import { POP, SPRING } from "./springs";

const STYLE: Record<string, string> = {
  live: "border-accent text-ink",
  winner: "border-accent bg-accent/15 text-ink",
  dead: "border-death/40 text-ink-3 line-through decoration-death/60",
  benched: "border-hairline text-ink-3",
};

function Chip({ v, sales, i }: { v: Variant; sales: number; i: number }) {
  // Pop only for sales that arrive while the screen is watched.
  const [mountSales] = useState(sales);
  const kind = v.status === "sim" ? "benched" : v.status;
  // Shake only for a kill that happens while the screen is watched.
  const [mountKind] = useState(kind);
  const justDied = kind === "dead" && mountKind !== "dead";
  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ ...SPRING, delay: i * 0.03 }}
      title={`${v.title}\n${v.audience} · ${v.product_type}${v.mutation ? ` · ${v.mutation}` : ""}`}
      className={`rounded-full border text-[15px] ${STYLE[kind]}`}
    >
     <span className={`flex items-center gap-2 px-3 py-1.5 ${justDied ? "shake-out" : ""}`}>
      <span className={`h-2 w-2 rounded-full ${kind === "winner" || kind === "live" ? "ping bg-accent" : kind === "dead" ? "bg-death" : "bg-ink-3"}`} />
      <span className="font-medium tabular-nums">{fmtEur(v.price_cents)}</span>
      {sales > 0 && (
        <motion.span key={sales} initial={sales > mountSales ? { scale: 0.5, opacity: 0 } : false} animate={{ scale: 1, opacity: 1 }} transition={POP} className="font-medium text-sale tabular-nums">
          {sales}✓
        </motion.span>
      )}
     </span>
    </motion.div>
  );
}

/** The selected idea as a timeline: one column per generation, only the variants that went on sale.
 * Live = blue ring, winner = filled blue (it breeds), dead = struck red, benched = grey. Untested ones are a count. */
export function Evolution({ variants, salesBy }: { variants: Variant[]; salesBy: Map<string, number> }) {
  const all = [...new Set(variants.map((v) => v.generation))].sort((a, b) => a - b);
  // The newest generations matter on stage; the full history is one click away (All ideas).
  const gens = all.slice(-MAX_COLS);
  const hidden = all.length - gens.length;
  if (!gens.length) return <div className="grid flex-1 place-items-center text-xl text-ink-3">Plant an idea to start.</div>;
  return (
    <div className="flex min-h-0 shrink gap-4 overflow-hidden pb-1">
      {hidden > 0 && (
        <div className="flex w-10 shrink-0 flex-col items-center justify-center gap-1 text-xs text-ink-3" title={`${hidden} earlier generations: open All ideas`}>
          <span className="text-lg">⋯</span>
          <span>+{hidden}</span>
        </div>
      )}
      {gens.map((g) => {
        const vs = variants.filter((v) => v.generation === g);
        const shown = vs.filter((v) => v.status !== "sim" || v.creem_product_id).sort((a, b) => order(a) - order(b) || b.price_cents - a.price_cents);
        const untested = vs.length - shown.length;
        return (
          <div key={g} className="flex min-h-0 min-w-0 flex-1 flex-col gap-2 overflow-hidden">
            <div className="flex items-baseline justify-between border-b border-hairline pb-2">
              <span className="text-[15px] font-semibold">Gen {g}</span>
              <span className="text-xs text-ink-3">{untested ? `+${untested} untested` : ""}</span>
            </div>
            <div className="flex flex-wrap content-start gap-2">
              {shown.slice(0, MAX_CHIPS).map((v, i) => <Chip key={v.id} v={v} sales={salesBy.get(v.id) ?? 0} i={i} />)}
            </div>
            {shown.length > MAX_CHIPS && <div className="text-xs text-ink-3">{rest(shown.slice(MAX_CHIPS))}</div>}
          </div>
        );
      })}
    </div>
  );
}
const MAX_COLS = 5;
/** Chips per generation on the main screen (winners and live first); the rest is a one-line count. Full detail: All ideas. */
const MAX_CHIPS = 2;
function rest(vs: Variant[]) {
  const n = (k: Variant["status"]) => vs.filter((v) => v.status === k).length;
  return [n("dead") && `+${n("dead")} died`, n("sim") && `${n("sim")} benched`, n("live") && `+${n("live")} on sale`, n("winner") && `+${n("winner")} winners`].filter(Boolean).join(" · ");
}
const order = (v: Variant) => ({ winner: 0, live: 1, sim: 2, dead: 3 })[v.status];
