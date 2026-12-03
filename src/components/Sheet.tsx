"use client";
import { AnimatePresence, motion } from "motion/react";
import { useEffect } from "react";
import { SPRING } from "./springs";

/** Full-screen detail view that rises over the dashboard. Esc or the close button returns. */
export function Sheet({ open, title, onClose, children }: { open: boolean; title: string; onClose: () => void; children: React.ReactNode }) {
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [open, onClose]);
  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-50 flex items-stretch justify-center bg-black/60 p-6 backdrop-blur-sm" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={title}
            initial={{ opacity: 0, y: 24, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 24, scale: 0.98 }}
            transition={SPRING}
            onClick={(e) => e.stopPropagation()}
            className="flex w-full max-w-[1500px] flex-col overflow-hidden rounded-3xl border border-hairline bg-card"
          >
            <div className="flex items-center justify-between border-b border-hairline px-8 py-5">
              <div className="text-xl font-semibold tracking-tight">{title}</div>
              <button type="button" onClick={onClose} className="press rounded-full border border-hairline px-4 py-1.5 text-sm text-ink-2 hover:text-ink" aria-label="Close">
                Close · Esc
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-auto p-8">{children}</div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
