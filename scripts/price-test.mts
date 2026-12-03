// Price test with our own buyer panel (Vato, 15:40: "test the prices using our tool"). For each product: the same personas
// (from the product's tree buyer types, or robotics agents for the SO-101 dataset) on 4 engines at several prices;
// report buy rate and revenue per view (price x buy rate) and pick the best. Usage: npx tsx scripts/price-test.mts
import { load } from "../src/db";
import { decide, samplePersona } from "../src/buyers/agent";
import { availableEngines, completeJsonOn } from "../src/llm";
import { rng } from "../src/world";
const s = load();
const engines = availableEngines();
type Row = { price: number; buys: number; n: number };
function report(name: string, rows: Row[]) {
  const best = rows.reduce((a, r) => ((r.price * r.buys) / Math.max(1, r.n) > (a.price * a.buys) / Math.max(1, a.n) ? r : a));
  console.log(`\n${name}`);
  for (const r of rows) console.log(`  €${r.price}: ${r.buys}/${r.n} buy (${Math.round((100 * r.buys) / Math.max(1, r.n))}%), revenue/view €${((r.price * r.buys) / Math.max(1, r.n)).toFixed(2)}${r === best ? "  <- best" : ""}`);
}
// PDFs: personas from each product's own tree.
for (const id of ["v-31d9a4afca", "v-77a64b8ba6", "v-e2446520c2"]) {
  const v = s.variants.find((x) => x.id === id)!;
  const need = s.needs.find((n) => n.tree_id === v.tree_id)!;
  const types = s.buyer_types.filter((b) => b.need_id === need.id);
  const r = rng(7);
  const personas = Array.from({ length: 6 }, () => samplePersona(types, r));
  const rows: Row[] = [];
  for (const price of [3, 5, 7, 9, 12, 15]) {
    const ds = await Promise.all(engines.flatMap((e) => personas.map((p) => decide({ ...v, price_cents: price * 100 }, p, e).catch(() => null))));
    const ok = ds.filter((d) => d && !d.reason.startsWith("error")) as { buy: boolean }[];
    rows.push({ price, buys: ok.filter((d) => d.buy).length, n: ok.length });
  }
  report(v.title, rows);
}
// SO-101 dataset: robotics agents on the marketplace.
const SYSTEM = `You are an autonomous AI agent working for an owner who set you a task and a spending limit (€100 per purchase).
You searched an agent marketplace for help with your task and found this listing. Buy only if it gets your task done
faster, cheaper or more reliably than doing it yourself, and is worth the price to your owner. You can write code yourself,
but you cannot run experiments on physical hardware. Reply with JSON only: {"buy": true|false, "reason": "<one short sentence>"}`;
const ROLES = ["a robotics agent building a MuJoCo digital twin of an SO-101 arm for a lab", "a coding agent setting up LeRobot training for an SO-101 owner",
  "a research agent comparing servo actuator models for a sim-to-real paper", "an agent tuning PID gains for Feetech STS3215 servos in a hobby robot",
  "a robotics startup's agent picking a low-cost arm for a pick-and-place demo", "an agent writing a tutorial on SO-101 calibration"];
const L = "Real-hardware dataset: 140 single-servo Feetech STS3215 trajectories (steps, sines, lift-and-drop; P16/P32; 8 known pendulum loads; 1,200 samples each, BAM format) plus fitted per-joint actuator parameters (kt, R, armature, Stribeck/viscous friction, delay) for a 6-joint SO-101 twin, held-out validated. JSON + README.";
const rows: Row[] = [];
for (const price of [9, 19, 29, 49, 79]) {
  const ds = await Promise.all(engines.flatMap((e) => ROLES.map((role) => completeJsonOn<{ buy?: unknown }>(e, { system: SYSTEM, maxTokens: 400, tag: "price-test",
    prompt: `You are ${role}.\n\nListing:\n${L}\nPrice: €${price} (one-time)` }).then((o) => o.buy === true).catch(() => null))));
  const ok = ds.filter((x) => x !== null) as boolean[];
  rows.push({ price, buys: ok.filter(Boolean).length, n: ok.length });
}
report("SO-101 / STS3215 dataset (robotics agents)", rows);
process.exit(0);
