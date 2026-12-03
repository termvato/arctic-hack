"use client";
import { AnimatePresence, motion } from "motion/react";
import type { AgentDecision } from "@/buyers/agent";
import type { Variant } from "@/contracts";
import { fmtEur } from "./Label";
import { SPRING } from "./springs";

/** The latest buyers in their own words, newest first: the line the presenter reads aloud. Buys in green. */
export function BuyerQuotes({ decisions, variants, running, max = 4 }: { decisions: AgentDecision[]; variants: Variant[]; running: boolean; max?: number }) {
  const at = decisions.reduce((m, d) => (d.at > m ? d.at : m), "");
  const rows = decisions.filter((d) => d.at === at).map((d, i) => ({ d, key: `${d.at}:${i}` })).reverse().slice(0, max);
  const byId = new Map(variants.map((v) => [v.id, v]));
  return (
    <div className="flex min-h-0 flex-col gap-2 border-t border-hairline pt-4">
      <div className="flex items-baseline justify-between text-sm">
        <span className="font-medium text-ink-2">What buyers said</span>
        {running && <span className="flex items-center gap-1.5 text-accent"><span className="h-1.5 w-1.5 animate-pulse rounded-full bg-accent" />shopping</span>}
      </div>
      {!rows.length ? (
        <div className="text-ink-3">Send buyers: each one decides, and says why.</div>
      ) : (
        <div className="flex min-h-0 flex-col gap-2 overflow-hidden">
          <AnimatePresence initial={false}>
            {rows.map(({ d, key }) => {
              const v = byId.get(d.variant_id);
              return (
                <motion.div key={key} layout initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={SPRING} className="flex items-baseline gap-3">
                  <span className={`mt-1 h-2.5 w-2.5 shrink-0 self-start rounded-full ${d.buy ? "bg-sale" : "bg-ink-3"}`} />
                  <span className="w-44 shrink-0 truncate text-[15px] font-medium" title={d.persona}>{d.persona.replace(/\s*\((human|agent)\)\s*$/i, "")}</span>
                  <span className="min-w-0 flex-1 truncate text-[15px] italic text-ink-2" title={d.reason}>“{d.reason}”</span>
                  <span className={`shrink-0 text-sm ${d.buy ? "font-medium text-sale" : "text-ink-3"}`}>{d.buy ? `bought${v ? ` ${fmtEur(v.price_cents)}` : ""}` : "passed"}</span>
                </motion.div>
              );
            })}
          </AnimatePresence>
        </div>
      )}
    </div>
  );
}
