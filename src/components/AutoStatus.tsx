"use client";
import { useEffect, useState } from "react";
import type { BuyerProgress } from "@/buyers/agent";
import type { GenProgress } from "@/evolve";

/** What the run in flight is doing right now, in words, and how far through the step it is (0 to 1). */
export function runStatus(progress: BuyerProgress | null, generation: GenProgress | null, fallback: string): { text: string; frac: number | null } {
  if (generation) {
    const count = generation.total ? ` · ${generation.done} of ${generation.total}` : "";
    const within = generation.total ? generation.done / generation.total : 0.5;
    return { text: `${generation.phase}${count}`, frac: Math.min(1, (generation.step - 1 + within) / generation.steps) };
  }
  if (progress && progress.total > 0) {
    const pay = progress.buys ? ` · ${progress.paid} of ${progress.buys} checkouts paid` : "";
    const text = progress.phase === "settling" ? `${progress.paid} orders paid · waiting for CREEM to confirm` : `${progress.decided} of ${progress.total} agent buyers decided${pay}`;
    // Decisions and checkouts both count: a buy is only done once its checkout has finished.
    return { text, frac: Math.min(1, (progress.decided + progress.checkouts) / (progress.total + progress.buys)) };
  }
  return { text: fallback, frac: null };
}

/** The autopilot status line: round, live step text with counts, seconds in this round, and a thin progress bar. */
export function AutoStatus({ round, maxRounds, step, progress, generation }: { round: number; maxRounds: number; step: string; progress: BuyerProgress | null; generation: GenProgress | null }) {
  const { text, frac } = runStatus(progress, generation, step);
  // Seconds since this round started, ticking locally, so the line moves even while one model call is out.
  const [secs, setSecs] = useState(0);
  useEffect(() => {
    const t0 = Date.now();
    const t = setInterval(() => setSecs(Math.round((Date.now() - t0) / 1000)), 500);
    return () => clearInterval(t);
  }, [round]);
  const line = `Autopilot · round ${round} of up to ${maxRounds} · ${text}`;
  return (
    <span className="flex min-w-0 flex-1 flex-col gap-1 text-sm text-ink-2" title={line}>
      <span className="flex min-w-0 items-center gap-2">
        <span className="breathe h-2 w-2 shrink-0 rounded-full bg-sale" />
        <span className="truncate">{line}</span>
        <span className="tabular shrink-0 text-ink-3">{secs} s</span>
      </span>
      <Bar key={generation?.step ?? 0} frac={frac} generation={generation} />
    </span>
  );
}

/** The thin bar. One model call (writing the new versions, about 11 s) reports nothing until it returns, so inside a
 *  generation step the bar also creeps with time towards the end of that step, never past it. Keyed by the step, so
 *  the creep starts from zero on every step. */
function Bar({ frac, generation }: { frac: number | null; generation: GenProgress | null }) {
  const [stepSecs, setStepSecs] = useState(0);
  useEffect(() => {
    const t0 = Date.now();
    const t = setInterval(() => setStepSecs((Date.now() - t0) / 1000), 500);
    return () => clearInterval(t);
  }, []);
  const creep = generation ? Math.min(generation.step / generation.steps - 0.02, (generation.step - 1 + 0.9 * (1 - Math.exp(-stepSecs / 6))) / generation.steps) : 0;
  const shown = Math.max(frac ?? 0.04, creep);
  return (
    <span className="h-0.5 w-full overflow-hidden rounded-full bg-hairline">
      <span className="block h-full rounded-full bg-sale transition-[width] duration-500 ease-out" style={{ width: `${Math.round(shown * 100)}%` }} />
    </span>
  );
}
