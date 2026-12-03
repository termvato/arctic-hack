// Live end-to-end: idea -> tree (real LLM + CREEM test products) -> Claude agent buyers -> webhook sales.
// Usage: DATA_SOURCE=live npx tsx scripts/live-run.mts "idea text" [visitsPerVariant]
import { evolveLane } from "../src/evolve";
import { runAgentBuyers } from "../src/buyers/agent";
import { closeBrowser } from "../src/buyers/checkout";
const [idea, vpv] = process.argv.slice(2);
let t0 = Date.now();
const tree = await evolveLane.createTree({ text: idea, origin: "founder" });
console.log(`tree ${tree.id} created in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
t0 = Date.now();
const r = await runAgentBuyers({ tree_id: tree.id, visitsPerVariant: Number(vpv ?? 3) });
console.log(`agent buyers in ${((Date.now() - t0) / 1000).toFixed(1)} s:`, JSON.stringify({ ...r, decisions: undefined }));
for (const d of r.decisions) console.log(d.buy ? "BUY " : "pass", d.variant_id, `€${d.budget_cents / 100}`, d.persona, "|", d.reason, d.paid === null ? "" : `paid=${d.paid}`);
await closeBrowser();
process.exit(0); // open SDK sockets otherwise keep the process alive
