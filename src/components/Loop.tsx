"use client";
import { motion } from "motion/react";
import { SPRING } from "./springs";

/** The whole product in one picture: Imagine > Sell for real > Learn, and round again. The judge's idea is the glowing
 * dot; it sits on the step the demo is at. Each step opens its details. */
export type Step = 0 | 1 | 2;

type Props = {
  active: Step | null;
  busy: boolean;
  facts: [string, string, string];
  onOpen: (s: Step) => void;
};

const STEPS: { title: string; what: string }[] = [
  { title: "Imagine", what: "AI writes 24 versions of your idea: price, buyer, format" },
  { title: "Sell for real", what: "The best 5 go on sale. Buyers pay at a real checkout" },
  { title: "Learn", what: "Sales pick the winners. Losers die, winners breed" },
];

export function Loop({ active, busy, facts, onOpen }: Props) {
  return (
    <div className="relative">
      <div className="grid grid-cols-[1fr_64px_1fr_64px_1fr] items-stretch">
        {STEPS.map((s, i) => (
          <Frag key={s.title} last={i === STEPS.length - 1} lit={active !== null && active > i}>
            <button
              type="button"
              onClick={() => onOpen(i as Step)}
              className={`press group relative flex flex-col gap-3 rounded-3xl border p-7 text-left transition-colors ${active === i ? "border-accent/60 bg-card-2 shadow-[0_0_40px_-12px_var(--accent)]" : "border-hairline bg-card hover:border-[#3a3a40]"}`}
            >
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium tabular-nums text-ink-3">{i + 1}</span>
                {active === i && (
                  <motion.span layoutId="idea-dot" transition={SPRING} className={`h-3.5 w-3.5 rounded-full bg-accent shadow-[0_0_18px_var(--accent)] ${busy ? "animate-pulse" : ""}`} />
                )}
              </div>
              <div className="text-4xl font-semibold tracking-tight">{s.title}</div>
              <div className="text-lg leading-snug text-ink-2">{s.what}</div>
              <div className="mt-auto flex items-center justify-between pt-2 text-base">
                <span className={active === i ? "text-ink" : "text-ink-3"}>{facts[i]}</span>
                <span className="text-sm text-ink-3 transition-colors group-hover:text-ink-2">Details ↗</span>
              </div>
            </button>
          </Frag>
        ))}
      </div>
      {/* The way back: every round starts from what real buyers chose. */}
      <svg className="mt-1 block h-14 w-full overflow-visible" viewBox="0 0 1000 56" preserveAspectRatio="none" aria-hidden>
        <path d="M 833 0 V 30 Q 833 44 819 44 H 181 Q 167 44 167 30 V 4" fill="none" stroke="var(--ink-3)" strokeWidth={1.5} strokeDasharray="5 6" vectorEffect="non-scaling-stroke" />
        <path d="M 162 12 L 167 2 L 172 12" fill="none" stroke="var(--ink-3)" strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
      </svg>
      <div className="-mt-6 text-center text-sm text-ink-3">
        <span className="bg-ground px-3">next round: new versions of the winners</span>
      </div>
    </div>
  );
}

function Frag({ children, last, lit }: { children: React.ReactNode; last: boolean; lit: boolean }) {
  return (
    <>
      {children}
      {!last && (
        <div className="flex items-center justify-center" aria-hidden>
          <svg width="48" height="16" viewBox="0 0 48 16">
            <path d="M2 8 H44 M37 2 L44 8 L37 14" fill="none" stroke={lit ? "var(--accent)" : "var(--ink-3)"} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </div>
      )}
    </>
  );
}
