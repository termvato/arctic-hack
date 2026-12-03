"use client";
import { motion } from "motion/react";
import { SPRING } from "./springs";

/** A bento card. If it has `onOpen`, the whole card opens its details. */
export function Tile({ title, hint, onOpen, className = "", children, i = 0 }: { title: string; hint?: string; onOpen?: () => void; className?: string; children: React.ReactNode; i?: number }) {
  return (
    <motion.section
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ ...SPRING, delay: i * 0.05 }}
      onClick={onOpen}
      whileHover={onOpen ? { y: -3 } : undefined}
      whileTap={onOpen ? { scale: 0.995 } : undefined}
      className={`group relative flex min-h-0 flex-col rounded-3xl border border-hairline bg-card p-6 ${onOpen ? "cursor-pointer transition-colors hover:border-[#3a3a40]" : ""} ${className}`}
    >
      <div className="sheen" style={{ ["--i" as string]: i }} aria-hidden />
      <div className="mb-3 flex items-center justify-between gap-3">
        <div className="text-sm font-medium tracking-wide text-ink-2">{title}</div>
        {onOpen && <div className="text-sm text-ink-3 transition-colors group-hover:text-ink-2">{hint ?? "Details"} ↗</div>}
      </div>
      {children}
    </motion.section>
  );
}
