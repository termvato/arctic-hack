"use client";
import { AnimatePresence, motion } from "motion/react";
import { SPRING } from "./springs";

export type GenResult = { id: number; generation: number; winners: number; died: number; errBefore: number | null; errAfter: number | null; twins: number };

/** The "Next generation" moment, stated once and big: who survived, who died, and how the model's error moved. Never takes clicks. */
export function GenSummary({ result }: { result: GenResult | null }) {
  const better = result && result.errBefore != null && result.errAfter != null ? result.errAfter < result.errBefore : null;
  return (
    <AnimatePresence>
      {result && (
        <motion.div
          key={result.id}
          initial={{ opacity: 0, y: 10, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -10 }}
          transition={SPRING}
          className="pointer-events-none absolute inset-x-0 top-6 z-10 mx-auto flex w-fit items-center gap-10 rounded-2xl border border-hairline bg-white/85 px-9 py-5 backdrop-blur-xl"
          role="status"
        >
          <div>
            <div className="eyebrow">Generation {result.generation} judged</div>
            <div className="title mt-1">Reality voted</div>
          </div>
          <Fig n={result.winners} label="winners breed" tone="text-accent" />
          <Fig n={result.died} label="variants died" tone="text-death" />
          {result.errAfter != null && (
            <div>
              <div className="text-3xl font-semibold tabular-nums tracking-tight">
                {result.errBefore != null && <span className="text-ink-3">{result.errBefore.toFixed(3)} → </span>}
                <span className={better ? "text-sale" : ""}>{result.errAfter.toFixed(3)}</span>
              </div>
              <div className="text-sm text-ink-2">model error (measured)</div>
            </div>
          )}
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
