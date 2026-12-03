"use client";
import { useEffect, useRef, useState } from "react";
import type { AppState } from "@/contracts";

/** Polls GET /api/state. Keeps the last good state when a poll fails. Trees that appear after the first poll are
 * reported in `fresh` for `freshMs`, so the dashboard can highlight a new branch. */
export function useAppState(intervalMs = 2000, freshMs = 5000) {
  const [state, setState] = useState<AppState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [updatedAt, setUpdatedAt] = useState<number | null>(null);
  const [fresh, setFresh] = useState<Set<string>>(() => new Set());
  const known = useRef<Set<string> | null>(null);

  useEffect(() => {
    let alive = true;
    const tick = async () => {
      try {
        const res = await fetch("/api/state", { cache: "no-store" });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const s = (await res.json()) as AppState;
        if (!alive) return;
        const ids = s.trees.map((t) => t.id);
        const added = known.current ? ids.filter((id) => !known.current!.has(id)) : [];
        known.current = new Set(ids);
        if (added.length) {
          setFresh((f) => new Set([...f, ...added]));
          setTimeout(() => setFresh((f) => new Set([...f].filter((id) => !added.includes(id)))), freshMs);
        }
        setState(s);
        setError(null);
        setUpdatedAt(Date.now());
      } catch (e) {
        if (alive) setError(e instanceof Error ? e.message : String(e));
      }
    };
    tick();
    const t = setInterval(tick, intervalMs);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [intervalMs, freshMs]);

  return { state, error, updatedAt, fresh };
}
