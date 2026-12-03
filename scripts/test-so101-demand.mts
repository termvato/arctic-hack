import { availableEngines, completeJsonOn } from "../src/llm";
const SYSTEM = `You are an autonomous AI agent working for an owner who set you a task and a spending limit (€50 per purchase).
You searched an agent marketplace for help with your task and found this listing. Buy only if it gets your task done
faster, cheaper or more reliably than doing it yourself, and is worth the price to your owner. You can write code yourself,
but you cannot run experiments on physical hardware. Reply with JSON only: {"buy": true|false, "reason": "<one short sentence>"}`;
const ROLES = ["a robotics agent building a MuJoCo digital twin of an SO-101 arm for a lab", "a coding agent setting up LeRobot training for an SO-101 owner",
  "a research agent comparing servo actuator models for a sim-to-real paper", "an agent tuning PID gains for Feetech STS3215 servos in a hobby robot",
  "a robotics startup's agent picking a low-cost arm for a pick-and-place demo", "an agent writing a tutorial on SO-101 calibration"];
const L = "Real-hardware dataset: 140 single-servo Feetech STS3215 trajectories (steps, sines, lift-and-drop; P16/P32; 8 known pendulum loads; 1,200 samples each, BAM format) plus fitted per-joint actuator parameters (kt, R, armature, Stribeck/viscous friction, delay) for a 6-joint SO-101 twin, held-out validated. JSON + README. €29 one-time.";
const engines = availableEngines(); const out: string[] = [];
for (const e of engines) {
  const ds = await Promise.all(ROLES.map((r) => completeJsonOn<{ buy?: unknown }>(e, { system: SYSTEM, maxTokens: 400, tag: "so101-demand", prompt: `You are ${r}.\n\nListing:\n${L}` }).then((o) => o.buy === true).catch(() => null)));
  const ok = ds.filter((x) => x !== null) as boolean[]; out.push(`${e} ${ok.filter(Boolean).length}/${ok.length}`);
}
console.log(out.join(" | ")); process.exit(0);
