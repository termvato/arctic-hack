"use client";
import { AnimatePresence, motion } from "motion/react";
import { SPRING } from "./springs";

export type GenResult = { id: number; generation: number; winners: number; died: number; errBefore: number | null; errAfter: number | null; twins: number };

/** The "Next round" moment, stated once and big: how many winners breed and how many versions died. Never takes clicks.
 * The model error lives in the Learn details. */
export function GenSummary({ result }: { result: GenResult | null }) {
  return (
    <AnimatePresence>
      {result && (
        <motion.div
          key={result.id}
          initial={{ opacity: 0, y: 10, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -10 }}
          transition={SPRING}
          className="pointer-events-none absolute inset-x-0 top-6 z-10 mx-auto flex w-fit items-center gap-10 rounded-2xl border border-hairline bg-card/90 px-9 py-5 backdrop-blur-xl"
          role="status"
        >
          <div>
            <div className="eyebrow">Round {result.generation + 1} done</div>
            <div className="title mt-1">Real buyers voted</div>
          </div>
          <Fig n={result.winners} label="winners get new versions" tone="text-accent" />
          <Fig n={result.died} label="versions died" tone="text-death" />
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function Fig({ n, label, tone }: { n: number; label: string; tone: string }) {
  return (
    <div>
      <div className={`text-3xl font-semibold tabular-nums tracking-tight ${tone}`}>{n}</div>
      <div className="text-sm text-ink-2">{label}</div>
    </div>
  );
}
