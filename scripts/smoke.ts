// Smoke: the mock state is valid against the contracts. Extend as lanes land.
import { AppState } from "../src/contracts";
import { mockState } from "../src/mock/seed";
const s = AppState.parse(mockState());
const a = JSON.stringify(mockState()), b = JSON.stringify(mockState());
if (a !== b) throw new Error("mock state is not deterministic");
console.log(`smoke ok: ${s.variants.length} variants, ${s.sales.length} sales, ${s.reports.length} generations, error ${s.reports.map((r) => r.error).join(" -> ")}`);

// Simulated buyers (mock backend: offline, deterministic).
import { simulateMarket } from "../src/sim-buyers";
process.env.DATA_SOURCE = "mock";
const simIn = { variants: s.variants.filter((v) => v.generation === s.trees[0].generation), buyer_types: s.buyer_types, seed: 1 };
Promise.all([simulateMarket(simIn), simulateMarket(simIn)]).then(([x, y]) => {
  if (JSON.stringify({ ...x, ms: 0 }) !== JSON.stringify({ ...y, ms: 0 })) throw new Error("sim-buyers mock is not deterministic");
  if (x.backend !== "mock" || !x.per_persona.length) throw new Error("sim-buyers mock produced nothing");
  console.log(`smoke ok: sim-buyers ${x.per_persona.length} decisions, ${x.per_variant.reduce((a, v) => a + v.buys, 0)} buys`);
});
