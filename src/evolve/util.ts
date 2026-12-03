// Small shared helpers for Kirill's lane (needs, variants, evolve): stable ids and a seeded rng.
import crypto from "node:crypto";

/** Stable short id from any parts: same input, same id, in mock and live. */
export function stableId(prefix: string, ...parts: (string | number)[]): string {
  return `${prefix}-${crypto.createHash("sha1").update(parts.join("|")).digest("hex").slice(0, 10)}`;
}

/** Deterministic rng in [0, 1) seeded from a string. */
export function rngFrom(seed: string): () => number {
  let s = parseInt(crypto.createHash("sha1").update(seed).digest("hex").slice(0, 8), 16) >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32);
}

export function pick<T>(r: () => number, xs: readonly T[]): T {
  return xs[Math.floor(r() * xs.length) % xs.length];
}

/** Round a price to a whole euro, at least 1 euro. */
export function roundPrice(cents: number): number {
  return Math.max(100, Math.round(cents / 100) * 100);
}
