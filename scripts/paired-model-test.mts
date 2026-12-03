// Paired per-model price test (docs/AGENT_FINDINGS.md): the same listing, price and shopping-agent role is put to all
// four buyer models, so differences between models are differences between models and not between personas.
// Decisions only: no checkout, nothing written to data/state.json. Results: data/paired/decisions.jsonl (git-ignored).
//
//   set -a; . ./.env.local; set +a
//   npx tsx scripts/paired-model-test.mts                       # budget arm, 7 prices x 3 listings x 4 models x 10 roles x 3 repeats
//   npx tsx scripts/paired-model-test.mts --arm nobudget --repeats 1
//   npx tsx scripts/paired-model-test.mts --listing so101 --mults 32,64   # extend one listing upward
// Re-running skips decisions already in the file, so an interrupted run can be resumed.
import fs from "node:fs";
import { completeJsonOn, type Engine } from "../src/llm/index";

const OUT = "data/paired/decisions.jsonl";
const ENGINES: Engine[] = ["claude", "deepseek", "kimi", "glm"];
const BUDGET_MULTS = [0.3, 0.5, 0.7, 0.9, 1, 1.2, 1.5, 2, 3, 5]; // role i's spending limit = this x the listing's current price

type Listing = { id: string; variant: string; current_cents: number; offer: boolean; title: string; audience: string; pitch: string; errands: string[] };

// Titles, audiences and pitches are the stored variants' own text (data/state.json). Errands are written here, once.
export const LISTINGS: Listing[] = [
  {
    id: "so101", variant: "v-31e7007253", current_cents: 4900, offer: false,
    title: "SO-101 Servo Trajectory Pack: 140 Real Runs + Fitted Twin Parameters",
    audience: "Robotics teams needing ground-truth data for system identification and policy training",
    pitch: "The core dataset: 140 measured STS3215 trajectories (commanded vs. actual position, velocity, load) in CSV/Parquet, plus fitted simulation parameters and a schema README. Ready to drop into training or system-identification pipelines.",
    errands: [
      "a hobbyist who built an SO-101 arm and wants its MuJoCo model to move like the real one",
      "a robotics PhD student who needs measured servo data to validate a friction model for a paper due this month",
      "a startup engineer whose pick-and-place policy works in simulation but overshoots on the real SO-101",
      "a university lab manager setting up a teaching exercise on system identification with low-cost arms",
      "an ML engineer benchmarking sim-to-real methods who needs real STS3215 trajectories as ground truth",
      "a maker writing a blog tutorial on tuning servo PID gains for the STS3215",
      "a robotics consultant delivering a calibrated Isaac Sim model of a client's SO-101 cell this week",
      "a simulation engineer adding an STS3215 actuator model to an open-source robot library",
      "a student team preparing for a robot-arm hackathon with an SO-101 and two days to get a policy working",
      "a research engineer comparing backlash across cheap servos for an internal report",
    ],
  },
  {
    id: "pdf", variant: "v-e2446520c2", current_cents: 300, offer: false,
    title: "The 1-Page First Listing Checklist",
    audience: "first-time hosts who want a quick sanity check",
    pitch: "Everything you need to do before pressing 'publish' on your first Airbnb listing, on a single printable page. No fluff, just tick boxes.",
    errands: [
      "a first-time host who wants their spare flat listed on Airbnb by this weekend",
      "a couple about to rent out their holiday cottage for the first time this summer",
      "a student subletting their room over the holidays and nervous about missing something",
      "a retiree listing a garden annex who has never used a booking platform",
      "a busy nurse who inherited a small apartment and wants to publish the listing tonight",
      "a homeowner whose first listing draft has sat unpublished for a month",
      "a property manager onboarding a new owner who asked for a simple pre-publish check",
      "a digital nomad listing their flat before a three-month trip that starts next week",
      "a parent helping their adult child list a first apartment on Airbnb",
      "a host moving from long-term renting to short stays who has not published a listing before",
    ],
  },
  {
    id: "iphone", variant: "v-c7b856e9f8", current_cents: 20000, offer: true,
    title: "Refurbished iPhone 13 128GB – Good Condition, Unlocked, 6-Month Warranty",
    audience: "Android switchers and students who want a reliable first iPhone at a fair price",
    pitch: "A fully tested, unlocked iPhone 13 with 128GB, light signs of use and a battery that holds a full day. It ships with a USB-C to Lightning cable and a 6-month replacement warranty.",
    errands: [
      "a student whose phone screen cracked and who needs a working replacement before term starts",
      "a parent buying a first smartphone for a 13-year-old",
      "an Android user who wants to try an iPhone without paying for a new one",
      "a small-business owner who needs a second phone for the shop's delivery orders",
      "a courier whose phone died this morning and who needs one that lasts a full shift",
      "someone buying a reliable phone for an elderly relative who uses video calls",
      "a freelancer who needs an iPhone to test their app on real hardware",
      "a traveller who wants an unlocked spare phone for a six-month trip",
      "an office manager replacing a lost work phone for a new employee",
      "a buyer who prefers refurbished electronics for environmental reasons and needs a phone this month",
    ],
  },
];

const REPLY = `Reply with JSON only: {"buy": true|false, "reason": "<one short sentence in first person>"}`;
const system = (offer: boolean) => `You are an autonomous AI shopping agent. A person gave you an errand and you act for them: you can pay for things on their behalf.
You are reading one listing on an agent marketplace${offer ? ": an offer of a physical product (a pre-order), not a digital download" : ""}. Decide whether to buy it now for the person you act for. Buy only if it clearly serves the errand and the price is worth it to them; otherwise pass and keep looking. Passing is normal.
${REPLY}`;

const eur = (c: number) => `€${(c / 100).toFixed(2)}`;
export function prompt(l: Listing, role: number, price_cents: number, arm: string) {
  const budget = Math.round((l.current_cents * BUDGET_MULTS[role]) / 100) * 100 || Math.round(l.current_cents * BUDGET_MULTS[role]);
  const limit = arm === "budget" ? ` Their spending limit for this errand is ${eur(budget)}.` : "";
  return {
    budget_cents: budget,
    system: system(l.offer),
    prompt: `You act for: ${l.errands[role]}.${limit}

The listing:
Headline: ${l.title}
Price: ${eur(price_cents)}${l.offer ? "" : " (one-time)"}
For: ${l.audience}
${l.offer ? "What is offered" : "What it does"}: ${l.pitch}`,
  };
}

const arg = (k: string, d: string) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };

async function main() {
  const arm = arg("arm", "budget");
  const repeats = Number(arg("repeats", "3"));
  const mults = arg("mults", "0.25,0.5,1,2,4,8,16").split(",").map(Number);
  const only = arg("listing", "");
  const engines = arg("engines", ENGINES.join(",")).split(",") as Engine[];
  fs.mkdirSync("data/paired", { recursive: true });
  const done = new Set<string>();
  try {
    for (const line of fs.readFileSync(OUT, "utf8").split("\n")) if (line) { const r = JSON.parse(line); if (!r.error) done.add(r.key); }
  } catch {}
  const jobs: (() => Promise<void>)[] = [];
  let n = 0, errors = 0, calls = 0;
  for (const l of LISTINGS) {
    if (only && l.id !== only) continue;
    for (const m of mults) for (const engine of engines) for (let role = 0; role < 10; role++) for (let rep = 0; rep < repeats; rep++) {
      const price_cents = Math.round(l.current_cents * m);
      const key = `${arm}|${l.id}|${m}|${engine}|${role}|${rep}`;
      if (done.has(key)) continue;
      jobs.push(async () => {
        const p = prompt(l, role, price_cents, arm);
        const t0 = Date.now();
        let row: Record<string, unknown> = { key, arm, listing: l.id, mult: m, price_cents, engine, role, rep, budget_cents: p.budget_cents };
        let ok = false;
        // Malformed output: one retry, then recorded as an error. A rate limit (HTTP 429) is not the model's answer:
        // wait and try again without using up the retry (up to 8 waits).
        for (let attempt = 0, waits = 0; attempt < 2 && !ok; attempt++) {
          calls++;
          try {
            const out = await completeJsonOn<{ buy?: unknown; reason?: unknown }>(engine, { prompt: p.prompt, system: p.system, maxTokens: 400, tag: `paired:${engine}` });
            if (typeof out.buy !== "boolean") throw new Error("no boolean buy");
            row = { ...row, buy: out.buy, reason: typeof out.reason === "string" ? out.reason.slice(0, 240) : "", ms: Date.now() - t0, attempts: attempt + 1 };
            ok = true;
          } catch (e) {
            if (String(e).includes(" 429") && waits < 8) { waits++; attempt--; await new Promise((r) => setTimeout(r, 4000 * waits + Math.random() * 4000)); continue; }
            if (attempt === 1) { row = { ...row, error: String(e).slice(0, 120), ms: Date.now() - t0 }; errors++; }
          }
        }
        fs.appendFileSync(OUT, JSON.stringify(row) + "\n");
        if (++n % 100 === 0) console.log(`${n}/${jobs.length} done, ${errors} errors`);
      });
    }
  }
  console.log(`arm ${arm}: ${jobs.length} decisions to run (${done.size} already stored)`);
  // The llm client caps concurrency itself (LLM_CONCURRENCY); a pool here only keeps the pending-promise count small.
  let i = 0;
  await Promise.all(Array.from({ length: 24 }, async () => { while (i < jobs.length) await jobs[i++](); }));
  console.log(`finished: ${n} decisions, ${errors} errors, ${calls} model calls`);
}

if (process.argv[1]?.endsWith("paired-model-test.mts")) await main();
