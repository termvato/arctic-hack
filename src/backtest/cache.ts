// File cache for Keenable and LLM responses (data/cache/, git-ignored), so a rerun of the backtest costs nothing.
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const DIR = process.env.BACKTEST_CACHE_DIR ?? path.join(process.cwd(), "data", "cache");

export const cacheStats = { hits: 0, misses: 0 };

/** Return the cached value for (kind, key) or compute, store and return it. Errors are not cached. */
export async function cached<T>(kind: string, key: unknown, fn: () => Promise<T>): Promise<T> {
  const h = crypto.createHash("sha256").update(JSON.stringify(key)).digest("hex").slice(0, 24);
  const file = path.join(DIR, kind, `${h}.json`);
  if (fs.existsSync(file)) {
    cacheStats.hits++;
    return (JSON.parse(fs.readFileSync(file, "utf8")) as { value: T }).value;
  }
  cacheStats.misses++;
  const value = await fn();
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify({ key, value }, null, 1));
  return value;
}
