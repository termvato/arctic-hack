// Claude agent buyers: the real side of the loop (test mode).
// Each visit: a persona drawn from the tree's buyer types reads a live variant (what the checkout page shows),
// decides with Claude, and logs one agent view. A "buy" goes through the real CREEM test checkout
// (Playwright + test card); the sale reaches state only through the CREEM webhook, never written here.
import fs from "node:fs";
import type { BuyerType, Variant } from "@/contracts";
import { load, mode, update } from "@/db";
import { availableEngines, completeJsonOn, type Engine } from "@/llm";
import { agentCheckout } from "@/creem";
import { payTestCheckout } from "./checkout";
import { allocateVisits } from "@/world";

export type AgentDecision = {
  at: string;
  tree_id: string;
  variant_id: string;
  persona: string;
  engine?: Engine; // which model played this buyer (not all Claude, so results are not one engine's taste)
  budget_cents: number;
  buy: boolean;
  reason: string;
  paid: boolean | null; // null = not attempted (no buy), false = checkout failed
};

const LOG = "data/agent_buyers.json";

function seeded(seed: number) {
  let s = seed % 2147483647 || 1;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}
function normal(r: () => number) {
  return Math.sqrt(-2 * Math.log(r() || 1e-9)) * Math.cos(2 * Math.PI * r());
}
function pickType(types: BuyerType[], r: () => number): BuyerType {
  let u = r();
  for (const t of types) if ((u -= t.share) <= 0) return t;
  return types[types.length - 1];
}

export function samplePersona(types: BuyerType[], r: () => number) {
  const t = pickType(types, r);
  const budget_cents = Math.max(100, Math.round(t.wtp_median_cents * Math.exp(t.wtp_spread * normal(r))));
  return { type: t, budget_cents, label: `${t.label} (${t.kind})` };
}

// What the page sells decides how the shopper is briefed. Root cause of offers being under-bought for the wrong reason
// (3 Dec): this said "one digital product" and "(one-time)" for every variant, so a refurbished phone at 200 euros or a
// dog-walking plan at 150 was judged as a download. An offer (product_type "other", see variants/index.ts) is the founder's
// own physical product or service on a pre-order page. Only the description differs; the bar for buying is the same.
export const isOffer = (v: Pick<Variant, "product_type">) => v.product_type === "other";

const REPLY = `Reply with JSON only: {"buy": true|false, "reason": "<one short sentence in first person>"}`;
const shopperSystem = (offer: boolean) =>
  offer
    ? `You are a shopper on an offer page: a pre-order for a physical product or a service (not a digital download), at the price shown.
Most visitors leave without buying (typical conversion is 1-5%). Buy only if this offer clearly fits your situation, you'd use it, and the price is within your budget and feels worth it. Walking away is normal.
${REPLY}`
    : `You are a shopper deciding whether to buy one digital product right now.
Most visitors leave without buying (typical conversion is 1-5%). Buy only if this product clearly fits your situation, you'd use it this week, and the price is within your budget and feels worth it. Walking away is normal.
${REPLY}`;

// Buyer types of kind "agent" shop like an AI agent on the CREEM Agentic Marketplace (Vato, 14:55: "we need products agents
// will buy"). For agent buyers, LLM buyers are the real target population, not a stand-in for humans.
const agentSystem = (offer: boolean) => `You are an autonomous AI agent working for an owner who set you a task and a spending limit.
You are reading one listing on an agent marketplace${offer ? ": an offer of a physical product or a service (a pre-order), not a digital download" : ""}. Buy only if it clearly helps finish your current task faster, cheaper
(in tokens or time) or more reliably than doing it yourself, and the price is worth it to your owner. You can do a lot
yourself, so most listings are not worth buying. Skipping is normal.
${REPLY}`;

const AGENT_TASKS = [
  "building a small SaaS for a client and wiring up payments this week",
  "launching a digital product for your owner and writing its sales page",
  "researching a market and producing a report for your owner by tonight",
  "automating your owner's e-commerce operations",
  "setting up analytics and pricing experiments for a new product",
];

const SITUATIONS = [
  "who clicked a link while scrolling",
  "actively looking for exactly this kind of help",
  "comparing a few options before deciding",
  "curious but not sure you need it",
  "in a hurry, with a problem to solve today",
];

/** The system + user prompt one visit sends. No budget and no cares list from our world model: the agent forms its own
 *  willingness to pay, so its decisions test our WTP assumptions instead of echoing them (12:40: with the budget shown,
 *  agents bought 6/6 under budget, 0/3 over). The price is shown as it is, at any size; an offer's terms (per month,
 *  what is included) are in its title and pitch, so only a digital product is labelled "(one-time)". */
export function buyerPrompt(v: Variant, persona: ReturnType<typeof samplePersona>): { system: string; prompt: string } {
  const offer = isOffer(v);
  const price = `Price: €${(v.price_cents / 100).toFixed(2)}${offer ? "" : " (one-time)"}`;
  if (persona.type.kind === "agent") {
    return {
      system: agentSystem(offer),
      prompt: `You are: ${persona.label}, currently ${AGENT_TASKS[persona.budget_cents % AGENT_TASKS.length]}.

The listing:
Headline: ${v.title}
${price}
For: ${v.audience}
${offer ? "What is offered" : "What it does"}: ${v.pitch}`,
    };
  }
  return {
    system: shopperSystem(offer),
    prompt: `Who you are: ${persona.label}, ${SITUATIONS[persona.budget_cents % SITUATIONS.length]}.
Decide from your own sense of what this is worth to you.

The ${offer ? "offer" : "product"} page:
Title: ${v.title}
${price}
For: ${v.audience}
${v.pitch}`,
  };
}

export async function decide(v: Variant, persona: ReturnType<typeof samplePersona>, engine: Engine = "claude"): Promise<{ buy: boolean; reason: string }> {
  const { system, prompt } = buyerPrompt(v, persona);
  const out = await completeJsonOn<{ buy?: unknown; reason?: unknown }>(engine, { prompt, system, maxTokens: 400, tag: `agent-buyer:${engine}` });
  return { buy: out.buy === true, reason: typeof out.reason === "string" ? out.reason.slice(0, 200) : "" };
}

function appendLog(rows: AgentDecision[]) {
  fs.mkdirSync("data", { recursive: true });
  let all: AgentDecision[] = [];
  try {
    all = JSON.parse(fs.readFileSync(LOG, "utf8"));
  } catch {}
  fs.writeFileSync(LOG, JSON.stringify([...all, ...rows].slice(-2000), null, 1));
}

/** Decisions of the round in flight, shown on the dashboard the moment each agent decides (paid stays null until
 *  the checkout finishes). Cleared when the round's rows reach the log. In memory only. */
const inFlight = new Map<string, AgentDecision[]>();

/** How many of this tree's decisions are from the round in flight; `clear` drops them (after a failed round). */
export function inFlightCount(tree_id: string, clear = false): number {
  const n = inFlight.get(tree_id)?.length ?? 0;
  if (clear) inFlight.delete(tree_id);
  return n;
}

export function readAgentLog(tree_id?: string): AgentDecision[] {
  try {
    const all: AgentDecision[] = [...JSON.parse(fs.readFileSync(LOG, "utf8")), ...[...inFlight.values()].flat()];
    return tree_id ? all.filter((d) => d.tree_id === tree_id) : all;
  } catch {
    return [];
  }
}

/** One round of agent shopping on a tree's live variants. Live mode only; in mock mode evolve simulates reality itself. */
export async function runAgentBuyers(opts: { tree_id: string; visitsPerVariant?: number; maxCheckouts?: number; seed?: number; engines?: Engine[] }) {
  if (mode() !== "live") return { skipped: "mock mode: evolve simulates buyers", decisions: [] as AgentDecision[] };
  const s = load();
  const tree = s.trees.find((t) => t.id === opts.tree_id);
  if (!tree) throw new Error(`no tree ${opts.tree_id}`);
  const need = s.needs.find((n) => n.tree_id === tree.id);
  const types = s.buyer_types.filter((b) => b.need_id === need?.id);
  const live = s.variants.filter((v) => v.tree_id === tree.id && v.status === "live" && v.creem_product_id);
  if (!types.length || !live.length) return { skipped: "no buyer types or no live variants with a CREEM product", decisions: [] };

  const r = seeded(opts.seed ?? Date.now());
  // Engines rotate across visits, so every variant is judged by several different models.
  const engines = opts.engines ?? availableEngines();
  let e = Math.floor(r() * engines.length);
  // Same visit budget as before (4 per live variant), split by the tested launch rule: more visits where the twin's
  // posterior says the revenue-best variant is likely to be, at least one for every live variant. An explicit
  // visitsPerVariant keeps the even split.
  const twins = s.twins.filter((t) => t.tree_id === tree.id);
  const share = opts.visitsPerVariant === undefined ? allocateVisits(live, twins, types, s.sales, s.exposures, 4 * live.length) : null;
  const visits = live.flatMap((v) => Array.from({ length: share?.get(v.id) ?? opts.visitsPerVariant ?? 4 }, () => ({ v, persona: samplePersona(types, r), engine: engines[e++ % engines.length] })));

  inFlight.set(tree.id, []);
  // Decide all visits in parallel (the llm client caps concurrency).
  // A failed model call is not a visit: retry once on Claude, then drop it. Counting it as a "pass" (as before
  // 3 Dec 14:00) lowered buy rates and showed "error: SyntaxError..." as a buyer quote.
  const tried = await Promise.all(
    visits.map(async ({ v, persona, engine }) => {
      for (const eng of engine === "claude" ? ["claude" as Engine] : [engine, "claude" as Engine]) {
        try {
          const d = await decide(v, persona, eng);
          inFlight.get(tree.id)?.push({ at: new Date().toISOString(), tree_id: tree.id, variant_id: v.id, persona: persona.label, engine: eng, budget_cents: persona.budget_cents, buy: d.buy, reason: d.reason, paid: null });
          return { v, persona, engine: eng, ...d };
        } catch {}
      }
      return null;
    }),
  );
  const decided = tried.filter((d): d is NonNullable<typeof d> => d !== null);

  // Every visit is a real agent view.
  update((st) => {
    for (const { v } of decided) st.exposures.push({ variant_id: v.id, source: "agent", views: 1 });
  });

  // Buys go through the real CREEM test checkout, 5 browsers at a time. The webhook records the sale.
  const buys = decided.filter((d) => d.buy).slice(0, opts.maxCheckouts ?? Infinity); // no default cap: a capped round censors real sales (12 of 40, 3 Dec)
  const paid = new Map<number, boolean>();
  for (let i = 0; i < buys.length; i += 5) {
    await Promise.all(
      buys.slice(i, i + 5).map(async (d, j) => {
        try {
          const url = await agentCheckout(d.v.creem_product_id!, `agent-${d.v.id}-${Date.now()}-${i + j}`);
          const res = await payTestCheckout({ url, email: `agent+${Date.now()}${i + j}@example.com`, name: d.persona.type.label.slice(0, 40) });
          paid.set(decided.indexOf(d), res.ok);
        } catch {
          paid.set(decided.indexOf(d), false);
        }
      }),
    );
  }

  const at = new Date().toISOString();
  const rows: AgentDecision[] = decided.map((d, i) => ({
    at,
    tree_id: tree.id,
    variant_id: d.v.id,
    persona: d.persona.label,
    engine: d.engine,
    budget_cents: d.persona.budget_cents,
    buy: d.buy,
    reason: d.reason,
    paid: d.buy ? (paid.get(i) ?? false) : null,
  }));
  appendLog(rows);
  inFlight.delete(tree.id);
  return { decisions: rows, views: rows.length, buys: buys.length, paid: [...paid.values()].filter(Boolean).length };
}
