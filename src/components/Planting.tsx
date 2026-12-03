"use client";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useState } from "react";
import { SPRING } from "./springs";

/** What createTree does, in order, with rough start times (measured live run: ~9 s in total). Narration, not a gauge. */
const STEPS: [number, string][] = [
  [0, "Reading the idea"],
  [1200, "Modelling who would buy"],
  [2600, "Writing 24 products"],
  [6200, "Market twin picks what to launch"],
  [7600, "Launching on CREEM"],
];

/** Non-blocking narration over the forest while a branch is being planted; it never takes clicks. */
export function Planting({ active }: { active: boolean }) {
  const [t0, setT0] = useState<number | null>(null);
  const [now, setNow] = useState(0);
  useEffect(() => {
    if (!active) return;
    const start = performance.now();
    const raf = requestAnimationFrame(() => setT0(start));
    const id = setInterval(() => setNow(performance.now() - start), 200);
    return () => {
      cancelAnimationFrame(raf);
      clearInterval(id);
      setT0(null);
      setNow(0);
    };
  }, [active]);
  const step = [...STEPS].reverse().find(([ms]) => now >= ms) ?? STEPS[0];
  return (
    <AnimatePresence>
      {active && t0 !== null && (
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8 }}
          transition={SPRING}
          className="pointer-events-none absolute inset-x-0 top-6 z-10 mx-auto flex w-fit flex-col items-center gap-3 rounded-2xl border border-hairline bg-card/90 px-8 py-5 backdrop-blur-xl"
          role="status"
        >
          <div className="eyebrow">Planting a new branch</div>
          <AnimatePresence mode="wait">
            <motion.div key={step[1]} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={SPRING} className="title">
              {step[1]}
            </motion.div>
          </AnimatePresence>
          <div className="h-[3px] w-64 overflow-hidden rounded-full bg-[var(--hairline)]">
            {/* Eases towards 95% over ~9 s; the branch appearing is the real finish. */}
            <motion.div className="h-full rounded-full bg-accent" initial={{ width: "2%" }} animate={{ width: "95%" }} transition={{ duration: 9, ease: [0.1, 0.6, 0.3, 1] }} />
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
