"use client";
import { motion } from "motion/react";
import { SPRING } from "./springs";

export const STAGES = ["Idea", "Launch", "Buyers", "Evolve"] as const;
export type Stage = 0 | 1 | 2 | 3;

/** Where the demo is: idea typed, 5 launched on CREEM, buyers shopping, ready to evolve. The marker glides between steps. */
export function StageRail({ stage, active }: { stage: Stage; active: boolean }) {
  return (
    <ol className="flex items-center gap-1 text-sm" aria-label="Demo progress">
      {STAGES.map((s, i) => {
        const done = i < stage;
        const cur = i === stage;
        return (
          <li key={s} className="flex items-center gap-1">
            <span className={`relative rounded-full px-3 py-1 ${cur ? "text-ink" : done ? "text-ink-2" : "text-ink-3"}`}>
              {cur && <motion.span layoutId="stage-marker" transition={SPRING} className="absolute inset-0 rounded-full border border-hairline bg-white" />}
              <span className="relative flex items-center gap-1.5">
                <span className={`h-1.5 w-1.5 rounded-full ${cur ? (active ? "animate-pulse bg-accent" : "bg-accent") : done ? "bg-ink-2" : "bg-[#d2d2d7]"}`} />
                {i + 1} {s}
              </span>
            </span>
            {i < STAGES.length - 1 && <span className="h-px w-4 bg-hairline" />}
          </li>
        );
      })}
    </ol>
  );
}
