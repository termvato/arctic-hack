// Smoke: the mock state is valid against the contracts. Extend as lanes land.
import { AppState } from "../src/contracts";
import { mockState } from "../src/mock/seed";
import { BacktestResult } from "../src/backtest/pipeline";
import { computeMockBacktest } from "../src/backtest/mock";
import backtestFixture from "../src/backtest/fixture.json";
const s = AppState.parse(mockState());
const a = JSON.stringify(mockState()), b = JSON.stringify(mockState());
if (a !== b) throw new Error("mock state is not deterministic");
console.log(`smoke ok: ${s.variants.length} variants, ${s.sales.length} sales, ${s.reports.length} generations, error ${s.reports.map((r) => r.error).join(" -> ")}`);

// Backtest: the offline mock fixture parses, and recomputing it gives the same result (no network, no LLM).
const bt = BacktestResult.parse(backtestFixture);
void computeMockBacktest().then((m) => {
  if (JSON.stringify(m) !== JSON.stringify(bt)) throw new Error("backtest mock fixture is stale: run npx tsx scripts/backtest.mts --mock");
  console.log(`smoke ok: backtest fixture ${bt.events.length} launches, ${bt.methods.length} methods, Time Machine leaks ${bt.methods[0].leak_count}`);
});
