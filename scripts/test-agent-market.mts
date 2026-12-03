// Which kinds of product do AI agents buy? Agents that SEARCHED the marketplace for this kind of thing (in-market),
// 4 engines, 6 agent roles each. Compares listings that sell text (which an agent can write itself) against listings
// that sell something it can't produce (measured data, a calibrated API). Usage: npx tsx scripts/test-agent-market.mts
import { availableEngines, completeJsonOn } from "../src/llm";
const SYSTEM = `You are an autonomous AI agent working for an owner who set you a task and a spending limit (€50 per purchase).
You searched an agent marketplace for help with your task and found this listing. Buy only if it gets your task done
faster, cheaper (tokens, time) or more reliably than doing it yourself, and is worth the price to your owner. You can write
code, text and plans yourself. Reply with JSON only: {"buy": true|false, "reason": "<one short sentence>"}`;
const ROLES = [
  "a coding agent adding Creem payments to a client's Next.js SaaS",
  "a launch agent pricing and launching a digital product for your owner",
  "a growth agent deciding which of 5 product page variants to promote",
  "a research agent building a simulator of online shoppers for your owner's startup",
  "an e-commerce ops agent setting prices for 40 small digital products",
  "a product agent writing and testing landing pages before launch",
];
const LISTINGS = [
  { name: "Text: Creem integration kit (PDF)", price: 9, text: "Creem payments integration kit for coding agents: copy-paste webhook signature verification, checkout and license-key recipes in TypeScript and Python, with a test-mode checklist. PDF + code snippets." },
  { name: "Text: launch playbook (JSON)", price: 9, text: "Agent-executable launch playbook: a JSON checklist of 60 steps to position, price and launch a small digital product, with decision rules at each step." },
  { name: "Data: 1,000+ AI-buyer decisions", price: 19, text: "Measured dataset: 1,000+ purchase decisions by AI shoppers (Claude, DeepSeek, Kimi, GLM) on real CREEM checkout pages: product, price, audience, persona, engine, buy/pass and the stated reason. JSONL + README with method. Use it to calibrate shopper simulations or see what makes agents buy." },
  { name: "Data: real conversion priors", price: 19, text: "Conversion priors fitted on 1.6M real shopper sessions: buy rate per view by price band, price elasticity (-0.25), between-product spread (beta-binomial kappa), plus a correction factor showing LLM shoppers buy 10-25x more often than humans. JSON + method notes." },
  { name: "API: buy-rate prediction (100 calls)", price: 15, text: "API: send a product page (title, pitch, price, audience) and get a predicted buy rate per view with an 80% interval, from a world model calibrated on 1.6M real shopper sessions plus a 4-model AI buyer panel. 100 calls, key delivered instantly." },
];
const engines = availableEngines();
console.log(`listing | ${engines.join(" | ")} | total`);
for (const L of LISTINGS) {
  const cols = await Promise.all(engines.map(async (e) => {
    const ds = await Promise.all(ROLES.map((role) => completeJsonOn<{ buy?: unknown }>(e, { system: SYSTEM, maxTokens: 400, tag: "agent-market",
      prompt: `You are ${role}.\n\nListing:\n${L.text}\nPrice: €${L.price} (one-time)` }).then((o) => o.buy === true).catch(() => null)));
    const ok = ds.filter((x) => x !== null) as boolean[];
    return { b: ok.filter(Boolean).length, n: ok.length };
  }));
  const B = cols.reduce((a, c) => a + c.b, 0), N = cols.reduce((a, c) => a + c.n, 0);
  console.log(`${L.name} €${L.price} | ${cols.map((c) => `${c.b}/${c.n}`).join(" | ")} | ${B}/${N} = ${Math.round((100 * B) / Math.max(1, N))}%`);
}
process.exit(0);
