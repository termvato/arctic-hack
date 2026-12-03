// Run the synthetic-human panel for one stored idea and print the human-market estimate per version.
//   set -a; . ./.env.local; set +a; DATA_SOURCE=live npx tsx scripts/synthetic-humans.mts <tree_id> [--fixture]
// --fixture also saves the run as src/sim-buyers/humans.fixture.json (what fixture mode shows, labelled as recorded).
import fs from "node:fs";
import { panelFor } from "../src/sim-buyers/panel";
import { estimate, threeReasons } from "../src/sim-buyers/humanMath";

const tree_id = process.argv[2];
if (!tree_id) throw new Error("usage: synthetic-humans.mts <tree_id> [--fixture]");
const a = await panelFor(tree_id, { run: true });
const p = a?.panel;
if (!p) throw new Error("no panel (unknown idea, or nothing on its shelf)");
console.log(`${p.idea}\n${p.n} synthetic humans, ${p.skipped} skipped, ${p.calls} calls, ${Math.round(p.ms / 1000)} s, engine ${p.engine}`);
for (const v of p.versions) {
  const e = estimate(p.rows, v)!;
  console.log(`  €${v.price_cents / 100}  ${e.buy}/${e.n} buy, ${e.consider} consider -> ${e.per_1000.sales.toFixed(1)} per 1,000 (${e.per_1000.lo.toFixed(1)}-${e.per_1000.hi.toFixed(1)})  ${v.title.slice(0, 70)}`);
}
for (const r of threeReasons(p.rows)) console.log(`\n[${r.decision}] ${r.backstory}\n  "${r.reason}"`);
if (process.argv.includes("--fixture")) {
  fs.writeFileSync("src/sim-buyers/humans.fixture.json", JSON.stringify({ ...p, origin: "recorded" }, null, 1) + "\n");
  console.log("\nsaved src/sim-buyers/humans.fixture.json");
}
