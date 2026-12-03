// Smoke: the mock state is valid against the contracts. Extend as lanes land.
import { AppState } from "../src/contracts";
import { mockState } from "../src/mock/seed";
const s = AppState.parse(mockState());
const a = JSON.stringify(mockState()), b = JSON.stringify(mockState());
if (a !== b) throw new Error("mock state is not deterministic");
console.log(`smoke ok: ${s.variants.length} variants, ${s.sales.length} sales, ${s.reports.length} generations, error ${s.reports.map((r) => r.error).join(" -> ")}`);
