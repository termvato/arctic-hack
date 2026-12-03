// Simulated buyers: an OASIS/MiroFish-style swarm of LLM personas with social influence.
// Personas are sampled from the world model's buyer types; each round every persona who has not bought yet sees a feed of
// 3 variants (popularity-biased, like OASIS hot-score recommendation) with "N bought this" and 1-2 earlier buyer comments,
// and replies {choice, p_buy, reason}. A purchase is a Bernoulli draw from p_buy. Rounds are sequential, so social proof
// from round r feeds round r+1. Backends: Verda (OpenAI-compatible, plain fetch), Anthropic Haiku via src/llm, or a seeded
// offline simulator when DATA_SOURCE is not "live".
import type { BuyerType, Variant } from "@/contracts";
import { mode } from "@/db";
import { completeJson } from "@/llm";
import { hash, rng } from "@/world";
import { parseDecision, type Decision } from "./parse";

export { parseDecision, type Decision } from "./parse";

export type Backend = "verda" | "anthropic" | "mock";

export type Persona = {
  id: string;
  buyer_type_id: string;
  label: string;
  kind: "human" | "agent";
  name: string;
  job: string;
  budget_cents: number;
  cares_about: string[];
};

export type SimInput = {
  variants: Variant[];
  buyer_types: BuyerType[];
  n_personas?: number; // default 120
  rounds?: number; // default 3
  seed?: number; // default 1
  social?: boolean; // default true; false = uniform feed, no social proof (ablation)
};

export type PersonaRow = {
  persona_id: string;
  buyer_type_id: string;
  variant_id: string; // chosen variant, or "none" when the persona walked away
  round: number;
  p_buy: number;
  buy: boolean;
  reason: string;
  feed: string[]; // variant ids shown (each counts as a view)
};

export type SimResult = {
  per_variant: { variant_id: string; views: number; buys: number; reasons: string[] }[];
  per_persona: PersonaRow[];
  calls: number;
  ms: number;
  backend: Backend;
  skipped: number; // decisions dropped after one retry
};

const FEED_SIZE = 3;
const MAX_COMMENTS = 2;

const FIRST = ["Anna", "Ben", "Chloe", "Daniel", "Elif", "Farid", "Greta", "Hugo", "Ines", "Jonas", "Kirsi", "Luca", "Maya", "Nils", "Olga", "Pedro", "Quinn", "Rosa", "Sami", "Tara", "Umar", "Vera", "Wim", "Yara", "Zofia"];
const LAST = ["Berg", "Costa", "Dubois", "Eriksen", "Fischer", "Garcia", "Horvat", "Ivanova", "Jansen", "Kowalski", "Laine", "Moreau", "Novak", "Oliveira", "Petrov", "Rossi", "Schmidt", "Tanaka", "Virtanen", "Weber"];
const JOBS = ["freelance designer", "web developer", "copywriter", "bookkeeper", "small agency owner", "consultant", "photographer", "virtual assistant", "translator", "startup founder", "marketing manager", "student", "video editor", "UX researcher", "online tutor"];

function normal(r: () => number): number {
  const u = Math.max(r(), 1e-12), v = r();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

const pick = <T>(r: () => number, xs: T[]): T => xs[Math.floor(r() * xs.length) % xs.length];

/** Sample personas from buyer types by share (largest-remainder counts, so small samples still match shares). */
export function samplePersonas(buyer_types: BuyerType[], n: number, seed: number): Persona[] {
  if (!buyer_types.length || n <= 0) return [];
  const r = rng(hash(`personas:${seed}`));
  const total = buyer_types.reduce((a, b) => a + b.share, 0) || 1;
  const exact = buyer_types.map((b) => (n * b.share) / total);
  const counts = exact.map(Math.floor);
  const order = exact.map((x, i) => ({ i, rem: x - Math.floor(x) })).sort((a, b) => b.rem - a.rem || a.i - b.i);
  for (let k = 0; counts.reduce((a, c) => a + c, 0) < n; k++) counts[order[k % order.length].i]++;
  const out: Persona[] = [];
  buyer_types.forEach((bt, ti) => {
    for (let j = 0; j < counts[ti]; j++) {
      out.push({
        id: `p${out.length + 1}`,
        buyer_type_id: bt.id,
        label: bt.label,
        kind: bt.kind,
        name: `${pick(r, FIRST)} ${pick(r, LAST)}`,
        job: pick(r, JOBS),
        budget_cents: Math.max(100, Math.round(bt.wtp_median_cents * Math.exp(bt.wtp_spread * normal(r)))),
        cares_about: bt.cares_about,
      });
    }
  });
  return out;
}

/** What a persona sees about one variant: earlier-round buys and up to 2 buyer comments. */
export type Proof = { bought: number; comments: string[] };

/** OASIS hot-score-style feed: sample FEED_SIZE distinct variants with weight 1 + buys so far (uniform if social off). */
export function sampleFeed(variants: Variant[], proof: Map<string, Proof>, r: () => number, social: boolean): Variant[] {
  const pool = [...variants];
  const out: Variant[] = [];
  while (out.length < FEED_SIZE && pool.length) {
    const w = pool.map((v) => (social ? 1 + (proof.get(v.id)?.bought ?? 0) : 1));
    let u = r() * w.reduce((a, x) => a + x, 0);
    let i = 0;
    while (i < pool.length - 1 && (u -= w[i]) > 0) i++;
    out.push(pool.splice(i, 1)[0]);
  }
  return out;
}

const eur = (cents: number) => `€${(cents / 100).toFixed(cents % 100 ? 2 : 0)}`;

// ---- prompt ----

// What the feed holds decides how it is described. It used to say "small digital products" for every feed, so an offer
// of the founder's own physical product or service (product_type "other") was judged as a download (3 Dec).
// Only the description differs between the two; the bar for buying is the same.
const isOffer = (v: Pick<Variant, "product_type">) => v.product_type === "other";

function feedKind(feed: Variant[]): string {
  const offers = feed.filter(isOffer).length;
  if (offers === 0) return "small digital products (templates, guides, checklists, tools) sold for a one-off price in EUR";
  if (offers === feed.length) return "offers of physical products or services (pre-order pages, not digital downloads), each at the price shown in EUR";
  return "digital products and offers of physical products or services (pre-order pages), each at the price shown in EUR";
}

export function systemFor(feed: Variant[]): string {
  return `You role-play one online shopper in a market simulation. Stay in character.
You see a short feed of ${feedKind(feed)}.
Be realistic: most visitors buy nothing. A typical product page converts only 1-3% of visitors, so walking away is the normal outcome and always fine.
Pick a product only if, as this person, you would actually pay for it today with your own (or your principal's) money. A price above your budget usually means no.
Other buyers' purchases and comments are information, not an obligation.
Reply with strict JSON only, no prose, no code fences:
{"choice": "<variant id>" or null, "p_buy": <number 0..1: your probability of actually paying for your choice right now; 0 if choice is null>, "reason": "<one short sentence in your voice>"}`;
}

export function buildPrompt(p: Persona, feed: Variant[], proof: Map<string, Proof>): string {
  const these = feed.some(isOffer) ? (feed.every(isOffer) ? "an offer like these" : "something like these") : "a product like these";
  const who =
    p.kind === "agent"
      ? `You are an AI purchasing agent buying on behalf of ${p.name}, a ${p.job} (segment: ${p.label}). Your mandate: buy only what clearly fits. Spending limit for ${these}: about ${eur(p.budget_cents)}. Criteria: ${p.cares_about.join(", ")}.`
      : `You are ${p.name}, a ${p.job} (segment: ${p.label}). You care about: ${p.cares_about.join(", ")}. For ${these} you would pay at most about ${eur(p.budget_cents)}.`;
  const items = feed.map((v) => {
    const pr = proof.get(v.id);
    const lines = [`[id: ${v.id}] "${v.title}" (${isOffer(v) ? "offer: physical product or service" : v.product_type}), ${eur(v.price_cents)}`, `  Pitch: ${v.pitch}`, `  For: ${v.audience}`];
    if (pr && pr.bought > 0) {
      lines.push(`  ${pr.bought} ${pr.bought === 1 ? "person" : "people"} bought this.`);
      for (const c of pr.comments) lines.push(`  Buyer comment: "${c}"`);
    }
    return lines.join("\n");
  });
  return `${who}\n\nYour feed:\n${items.join("\n\n")}\n\nChoose one id or null.`;
}

// ---- mock decision (offline, deterministic) ----

/** Seeded stand-in for an LLM buyer: affordability x match x social proof, argmax over the feed, walk away if weak. */
export function mockDecide(p: Persona, feed: Variant[], proof: Map<string, Proof>, social = true): Decision {
  let best: { v: Variant; p: number } | null = null;
  for (const v of feed) {
    const afford = 1 / (1 + (v.price_cents / p.budget_cents) ** 3);
    const text = `${v.title} ${v.pitch} ${v.audience}`.toLowerCase();
    const hits = p.cares_about.filter((c) => text.includes(c.toLowerCase().slice(0, 4))).length;
    const match = 0.8 + 0.4 * (p.cares_about.length ? hits / p.cares_about.length : 0.5);
    const bought = social ? (proof.get(v.id)?.bought ?? 0) : 0;
    const prob = Math.min(0.95, 0.15 * afford * match * (1 + 0.35 * Math.log1p(bought)));
    if (!best || prob > best.p) best = { v, p: prob };
  }
  if (!best || best.p < 0.02) return { choice: null, p_buy: 0, reason: `Nothing here is worth it to me within about ${eur(p.budget_cents)}.` };
  const pr = social ? proof.get(best.v.id) : undefined;
  const why = best.v.price_cents <= p.budget_cents ? `${eur(best.v.price_cents)} fits my budget` : `a bit over budget but close`;
  const herd = pr && pr.bought > 0 ? `, and ${pr.bought} others bought it` : "";
  return { choice: best.v.id, p_buy: Number(best.p.toFixed(3)), reason: `${why} and it covers ${p.cares_about[0] ?? "what I need"}${herd}.` };
}

// ---- LLM backends ----

export function backend(): Backend {
  if (mode() !== "live") return "mock";
  return process.env.VERDA_API_KEY ? "verda" : "anthropic";
}

async function verdaText(system: string, prompt: string): Promise<string> {
  const base = (process.env.VERDA_BASE_URL ?? "https://inference.verda.com/v1").replace(/\/+$/, "");
  const res = await fetch(`${base}/chat/completions`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${process.env.VERDA_API_KEY}` },
    body: JSON.stringify({
      model: process.env.VERDA_MODEL ?? "deepseek-4-1-flash-1017",
      messages: [
        { role: "system", content: system },
        { role: "user", content: prompt },
      ],
      max_tokens: 300,
      temperature: 0.7,
    }),
    signal: AbortSignal.timeout(60_000),
  });
  if (!res.ok) throw new Error(`verda ${res.status}`); // never echo the request (it carries the key)
  const j = (await res.json()) as { choices?: { message?: { content?: string | null } }[] };
  return j.choices?.[0]?.message?.content ?? "";
}

/** Run fn over items with at most `limit` in flight; results keep input order. */
async function mapLimit<T, R>(items: T[], limit: number, fn: (x: T, i: number) => Promise<R>): Promise<R[]> {
  const out = new Array<R>(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i], i);
    }
  };
  await Promise.all(Array.from({ length: Math.max(1, Math.min(limit, items.length)) }, worker));
  return out;
}

// ---- the market ----

export async function simulateMarket(input: SimInput): Promise<SimResult> {
  const t0 = Date.now();
  const { variants, buyer_types } = input;
  const n = input.n_personas ?? 120;
  const rounds = input.rounds ?? 3;
  const seed = input.seed ?? 1;
  const social = input.social ?? true;
  const be = backend();
  const concurrency = Math.max(1, Number(process.env.SIM_CONCURRENCY ?? 16) || 16);

  const personas = samplePersonas(buyer_types, n, seed);
  const stats = new Map(variants.map((v) => [v.id, { views: 0, buys: 0, reasons: [] as string[] }]));
  const comments = new Map<string, { round: number; text: string }[]>(variants.map((v) => [v.id, []]));
  const bought = new Set<string>();
  const rows: PersonaRow[] = [];
  let calls = 0, skipped = 0;

  const decide = async (p: Persona, feed: Variant[], proof: Map<string, Proof>): Promise<Decision | null> => {
    const ids = feed.map((v) => v.id);
    if (be === "mock") {
      calls++;
      return mockDecide(p, feed, proof, social);
    }
    const prompt = buildPrompt(p, feed, proof);
    const system = systemFor(feed);
    for (let attempt = 0; attempt < 2; attempt++) {
      calls++;
      try {
        if (be === "verda") {
          const d = parseDecision(await verdaText(system, prompt), ids);
          if (d) return d;
        } else {
          const raw = await completeJson<unknown>({ prompt, system, model: "fast", maxTokens: 300, tag: "sim.buyer" });
          const d = parseDecision(JSON.stringify(raw), ids);
          if (d) return d;
        }
      } catch {
        // network / HTTP / JSON error: retry once, then skip
      }
    }
    return null;
  };

  for (let round = 1; round <= rounds; round++) {
    // Social proof visible this round = everything up to the end of the previous round.
    const proof = new Map<string, Proof>(
      variants.map((v) => [
        v.id,
        {
          bought: social ? stats.get(v.id)!.buys : 0,
          comments: social ? comments.get(v.id)!.slice(-MAX_COMMENTS).map((c) => c.text) : [],
        },
      ]),
    );
    const active = personas.filter((p) => !bought.has(p.id)); // a buyer leaves the market
    const jobs = active.map((p) => ({ p, feed: sampleFeed(variants, proof, rng(hash(`feed:${seed}:${round}:${p.id}`)), social) }));
    const decisions = await mapLimit(jobs, concurrency, ({ p, feed }) => decide(p, feed, proof));

    jobs.forEach(({ p, feed }, i) => {
      const d = decisions[i];
      if (!d) {
        skipped++;
        return;
      }
      for (const v of feed) stats.get(v.id)!.views++;
      const u = rng(hash(`buy:${seed}:${round}:${p.id}`))();
      const buy = d.choice !== null && u < d.p_buy;
      rows.push({ persona_id: p.id, buyer_type_id: p.buyer_type_id, variant_id: d.choice ?? "none", round, p_buy: d.p_buy, buy, reason: d.reason, feed: feed.map((v) => v.id) });
      if (buy && d.choice) {
        bought.add(p.id);
        const s = stats.get(d.choice)!;
        s.buys++;
        if (d.reason) {
          s.reasons.push(d.reason);
          comments.get(d.choice)!.push({ round, text: d.reason.slice(0, 140) });
        }
      }
    });
  }

  return {
    per_variant: variants.map((v) => ({ variant_id: v.id, ...stats.get(v.id)! })),
    per_persona: rows,
    calls,
    ms: Date.now() - t0,
    backend: be,
    skipped,
  };
}
