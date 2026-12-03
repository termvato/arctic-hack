"use client";
import { useEffect, useRef, useState } from "react";

/**
 * Animates a number towards `target` on a critically damped spring (damping 1.0, response ~0.5 s).
 * Each new target starts from the value currently on screen, so a mid-flight update never jumps.
 * Reduced motion: jumps straight to the target.
 */
export function useCountUp(target: number | null | undefined, response = 0.5): number | null {
  const [shown, setShown] = useState<number | null>(target ?? null);
  const cur = useRef<number | null>(target ?? null);
  const vel = useRef(0);
  useEffect(() => {
    // All state updates happen inside animation frames, never synchronously in the effect.
    let raf = 0;
    if (target == null) {
      cur.current = null;
      raf = requestAnimationFrame(() => setShown(null));
      return () => cancelAnimationFrame(raf);
    }
    const reduce = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (reduce) {
      cur.current = target;
      vel.current = 0;
      raf = requestAnimationFrame(() => setShown(target));
      return () => cancelAnimationFrame(raf);
    }
    // First value counts up from 0 so the number arrives with motion; later values start from what's on screen.
    if (cur.current == null) {
      cur.current = 0;
      vel.current = 0;
    }
    const w = (2 * Math.PI) / response;
    let last = performance.now();
    const step = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const x = cur.current!;
      // Critically damped spring: a = -w^2 (x - target) - 2 w v
      const a = -w * w * (x - target) - 2 * w * vel.current;
      vel.current += a * dt;
      cur.current = x + vel.current * dt;
      if (Math.abs(cur.current - target) < Math.abs(target) * 1e-4 + 1e-6 && Math.abs(vel.current) < 1e-3) {
        cur.current = target;
        vel.current = 0;
        setShown(target);
        return;
      }
      setShown(cur.current);
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target, response]);
  return shown;
}
