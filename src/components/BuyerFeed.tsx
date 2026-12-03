"use client";
import { AnimatePresence, motion } from "motion/react";
import type { AgentDecision } from "@/buyers/agent";
import type { Variant } from "@/contracts";
import { fmtEur, Label } from "./Label";
import { POP, SPRING } from "./springs";

/** Buys and visits in the latest round (for the Live / Buyers switch). */
export function latestRound(decisions: AgentDecision[]) {
  const at = decisions.reduce((m, d) => (d.at > m ? d.at : m), "");
  const round = decisions.filter((d) => d.at === at);
  const by = new Map<string, number>();
  for (const d of round) if (d.engine) by.set(d.engine, (by.get(d.engine) ?? 0) + 1);
  const engines = [...by].sort((a, b) => b[1] - a[1]).map(([e, n]) => `${e} ${n}`).join(" · ");
  return { visits: round.length, buys: round.filter((d) => d.buy).length, engines };
}

/** The latest buyer round, newest first: who visited, what they did, and why in their own words.
 * A purchase pops green (it really paid through the CREEM test checkout); a pass stays grey. */
export function BuyerFeed({ decisions, variants, running }: { decisions: AgentDecision[]; variants: Variant[]; running: boolean }) {
  const at = decisions.reduce((m, d) => (d.at > m ? d.at : m), "");
  const round = decisions.filter((d) => d.at === at);
  const byId = new Map(variants.map((v) => [v.id, v]));
  const bought = round.filter((d) => d.buy).length;
  const rows = round.map((d, i) => ({ d, key: `${d.at}:${i}` })).reverse().slice(0, 20);
  if (!round.length && !running) return <div className="py-8 text-ink-3">No buyers yet. Send buyers to see who buys and why.</div>;
  return (
    <div className="flex min-h-0 flex-col gap-2">
      <div className="flex items-baseline justify-end">
        <div className="text-sm text-ink-2">
          {running && <span className="mr-2 inline-flex items-center gap-1.5 text-accent"><span className="h-1.5 w-1.5 animate-pulse rounded-full bg-accent" />shopping</span>}
          {bought} of {round.length} bought
          <Label kind="measured" />
        </div>
      </div>
      <div className="min-h-0 overflow-y-auto pr-1">
        <AnimatePresence initial={false}>
          {rows.map(({ d, key }) => {
            const v = byId.get(d.variant_id);
            return (
              <motion.div key={key} layout initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={SPRING} className="flex gap-3 border-b border-[var(--hairline)] py-2.5 last:border-b-0">
                <motion.span
                  initial={d.buy ? { scale: 0.4 } : false}
                  animate={{ scale: 1 }}
                  transition={POP}
                  className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${d.buy ? (d.paid === false ? "border-2 border-sale bg-card" : "bg-sale") : "bg-[var(--ink-3)]"}`}
                  title={d.buy ? (d.paid === false ? "decided to buy, checkout failed" : "bought and paid (CREEM test checkout)") : "passed"}
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline justify-between gap-2 text-sm">
                    <span className="truncate font-medium">{d.persona.replace(/\s*\((human|agent)\)\s*$/i, "")}</span>
                    <span className={`shrink-0 ${d.buy ? "font-medium text-sale" : "text-ink-3"}`}>{d.buy ? `bought${v ? ` ${fmtEur(v.price_cents)}` : ""}` : "passed"}</span>
                  </div>
                  <div className="line-clamp-2 text-sm leading-snug text-ink-2">“{d.reason}”</div>
                  {(v || d.engine) && (
                    <div className="mt-1 flex items-center gap-2 text-xs text-ink-3">
                      {d.engine && <span className="shrink-0 rounded-full border border-hairline px-1.5 py-px text-[10px] uppercase tracking-wider">{d.engine}</span>}
                      <span className="truncate">{v?.title}</span>
                    </div>
                  )}
                </div>
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>
    </div>
  );
}
