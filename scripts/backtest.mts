// Usage: npx tsx scripts/backtest.mts          live run (Keenable Time Machine + LLM), writes data/backtest.json
//        npx tsx scripts/backtest.mts --mock   offline, writes the deterministic fixture src/backtest/fixture.json
// Live responses are cached in data/cache/, so a rerun is free. Keys come from .env.local and are never printed.
import fs from "node:fs";
import path from "node:path";

const isMock = process.argv.includes("--mock");
if (!isMock) {
  if (fs.existsSync(".env.local")) process.loadEnvFile(".env.local");
  process.env.DATA_SOURCE = "live";
}

const { EVENTS } = await import("../src/backtest/events");
const { BacktestResult, runBacktest } = await import("../src/backtest/pipeline");

if (isMock) {
  const { computeMockBacktest } = await import("../src/backtest/mock");
  const r = BacktestResult.parse(await computeMockBacktest());
  fs.writeFileSync("src/backtest/fixture.json", JSON.stringify(r, null, 1) + "\n");
  console.log("wrote src/backtest/fixture.json (mock)");
} else {
  const { liveDeps } = await import("../src/backtest/live");
  const { keenableCalls } = await import("../src/backtest/keenable-tm");
  const { cacheStats } = await import("../src/backtest/cache");
  const { callLog } = await import("../src/llm");
  const t0 = Date.now();
  const r = await runBacktest(EVENTS, liveDeps(), { concurrency: 4 });
  const file = path.join("data", "backtest.json");
  const fresh = {
    tm_search: keenableCalls.tm_search,
    tm_fetch_pages: keenableCalls.tm_fetch_pages,
    live_search: keenableCalls.live_search,
    keenable_usd: keenableCalls.usd,
    llm_calls: callLog.length,
    llm_in_tokens: callLog.reduce((a, c) => a + c.in, 0),
    llm_out_tokens: callLog.reduce((a, c) => a + c.out, 0),
  };
  let wall_s = (Date.now() - t0) / 1000;
  // Cached answers cost nothing now but did once: when this run reused the cache, carry the earlier run's calls and
  // wall time forward, so `cost` and `wall_s` stay what it takes to produce this result from an empty cache.
  if (cacheStats.hits > 0 && fs.existsSync(file)) {
    const prev = BacktestResult.parse(JSON.parse(fs.readFileSync(file, "utf8")));
    for (const k of Object.keys(fresh) as (keyof typeof fresh)[]) fresh[k] += prev.cost[k];
    wall_s = prev.wall_s + (cacheStats.misses > 0 ? wall_s : 0);
  }
  const out = BacktestResult.parse({
    ...r,
    cost: { ...fresh, keenable_usd: Number(fresh.keenable_usd.toFixed(4)), cache_hits: cacheStats.hits },
    wall_s: Math.round(wall_s * 10) / 10,
  });
  fs.mkdirSync("data", { recursive: true });
  fs.writeFileSync(file, JSON.stringify(out, null, 1) + "\n");
  const f = (x: number | null) => (x === null ? "  n/a" : x.toFixed(2).padStart(5));
  for (const m of out.methods)
    console.log(`${m.id.padEnd(10)} rho ${f(m.spearman.est)} [${f(m.spearman.lo)},${f(m.spearman.hi)}]  auroc ${f(m.auroc.est)} [${f(m.auroc.lo)},${f(m.auroc.hi)}]  p ${f(m.p_perm)}  leaks ${m.leak_count}`);
  console.log(`cost ${JSON.stringify(out.cost)} wall ${out.wall_s}s -> ${file}`);
  const tmLeaks = out.methods.find((m) => m.id === "world")!.leak_count;
  if (tmLeaks > 0) console.error(`WARNING: ${tmLeaks} Time Machine pages acquired after as_of`);
}
