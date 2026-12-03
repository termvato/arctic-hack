// Synthetic humans: the panel behind the "Human market: modelled" number. Method and the sim-to-real check:
// docs/SYNTHETIC_HUMANS.md. Built on the simulated crowd in ./index.ts (same buyer types, same seeded sampling).
//
// What is different from the crowd (docs/RESEARCH.md, section D):
//  - each person has a concrete backstory, and many are simply not in the market (Argyle et al. 2023);
//  - the person is told plainly that prices are being tested, so a price says nothing else about the product
//    ("unblinding", Gui and Toubia 2023);
//  - the person answers in free text; a second pass maps the text to buy / consider / pass and must quote the span
//    that shows it (Maier et al. 2025);
//  - the shelf is shuffled per person and the position of every version is logged (ACES, Allouah et al. 2025).
// The synthetic buy rate is never used raw: `calibrate` maps it to the level of recorded human purchases, with an
// offset fitted on recorded same-item data (scripts/synthetic-humans-check.mts -> humans.calibration.json).
// Results are never written as sales or exposures and never update the market twin.
import type { BuyerType, Variant } from "@/contracts";
import { complete, completeJson } from "@/llm";
import { hash, rng } from "@/world";
import type { HumanRow, Intent } from "./humanMath";

export * from "./humanMath";

export type Human = {
  id: string;
  in_market: boolean; // false = landed on the page without a need for it
  buyer_type_id: string | null; // the idea's buyer type this person belongs to, or null when not in the market
  segment: string;
  age: string;
  job: string;
  income: string;
  country: string;
  owns: string;
  shops: string;
  budget_cents: number | null;
  backstory: string; // the one line shown on screen and given to the model
};

export type PanelResult = {
  rows: HumanRow[];
  n: number; // synthetic humans who answered
  skipped: number;
  last_error?: string; // why the last skipped person was skipped (for the log; never shown)
  calls: number;
  ms: number;
  engine: string;
  origin: "live" | "recorded" | "offline";
};

// ---- who the synthetic humans are ----
// Every distribution is listed in docs/SYNTHETIC_HUMANS.md with its source. "assumed" = we chose it, no source.

/** Share of page visitors who belong to one of the idea's buyer types. Assumed: no source; the calibration absorbs the level. */
export const IN_MARKET = 0.6;

type Weighted<T> = [T, number][];
// Age of online shoppers: assumed (roughly flat over working ages, fewer over 65).
const AGE: Weighted<string> = [["18-24", 0.16], ["25-34", 0.26], ["35-44", 0.22], ["45-54", 0.17], ["55-64", 0.12], ["65+", 0.07]];
// Income band: assumed (three bands, half in the middle).
const INCOME: Weighted<string> = [["tight budget", 0.3], ["middle income", 0.5], ["comfortable income", 0.2]];
// Country: assumed (European stores; not weighted by population).
const COUNTRY: Weighted<string> = [["Germany", 0.18], ["France", 0.14], ["Poland", 0.1], ["Spain", 0.1], ["Italy", 0.1], ["Netherlands", 0.08], ["Finland", 0.06], ["Romania", 0.06], ["Sweden", 0.06], ["Portugal", 0.06], ["Ireland", 0.06]];
// What they already have for this job: assumed.
const OWNS: Weighted<string> = [["already has something that does this job well enough", 0.45], ["has an older or weaker one and sometimes thinks about replacing it", 0.3], ["has nothing for this yet", 0.25]];
// How they shop: assumed.
const SHOPS: Weighted<string> = [["compares prices on several sites before buying anything", 0.3], ["reads reviews for days and rarely buys on the first visit", 0.25], ["waits for a discount", 0.2], ["buys quickly once something looks right", 0.15], ["sticks to brands and shops already trusted", 0.1]];
// Why someone who is not in the market is on the page: assumed.
const DRIFT: Weighted<string> = [["clicked a link out of curiosity", 0.4], ["is killing time browsing", 0.3], ["is looking for something else and landed here", 0.2], ["is checking it for a friend, not to buy", 0.1]];
const JOBS = ["nurse", "warehouse worker", "teacher", "software developer", "student", "retired", "shop assistant", "accountant", "electrician", "freelance designer", "office administrator", "delivery driver", "engineer", "stay-at-home parent", "small business owner", "researcher", "call-centre agent", "marketing manager"];

function draw<T>(r: () => number, xs: Weighted<T>): T {
  let u = r() * xs.reduce((a, x) => a + x[1], 0);
  for (const [x, w] of xs) if ((u -= w) <= 0) return x;
  return xs[xs.length - 1][0];
}

function normal(r: () => number): number {
  const u = Math.max(r(), 1e-12), v = r();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

const eur = (cents: number) => `€${(cents / 100).toFixed(cents % 100 ? 2 : 0)}`;

/** Sample `n` synthetic humans for an idea. Same seed, same people. In-market people come from the idea's buyer types
 *  by share (human-kind types only when there are any) and carry that type's budget; the rest have no need for it. */
export function sampleHumans(buyer_types: BuyerType[], n: number, seed: number, inMarket = IN_MARKET): Human[] {
  const r = rng(hash(`humans:${seed}`));
  const people = buyer_types.filter((b) => b.kind === "human");
  const types: Weighted<BuyerType> = (people.length ? people : buyer_types).map((b) => [b, b.share]);
  const out: Human[] = [];
  for (let i = 0; i < n; i++) {
    const age = draw(r, AGE), income = draw(r, INCOME), country = draw(r, COUNTRY), owns = draw(r, OWNS), shops = draw(r, SHOPS);
    const anyJob = age === "65+" ? "retired" : JOBS[Math.floor(r() * JOBS.length) % JOBS.length];
    const bt = types.length && r() < inMarket ? draw(r, types) : null;
    // Someone in one of the idea's buyer types is described by that type (a random job next to "research student"
    // made incoherent people); only people outside the market get a job from the list.
    const job = bt ? bt.label : anyJob;
    const drift = draw(r, DRIFT);
    const budget = bt ? Math.max(100, Math.round(bt.wtp_median_cents * Math.exp(bt.wtp_spread * normal(r)))) : null;
    const who = `${age}, ${bt ? "" : `${anyJob}, `}${income}, lives in ${country}`;
    const backstory = bt
      ? `${who}. ${cap(bt.label)}; cares about ${bt.cares_about.slice(0, 3).join(", ") || "value"}. ${cap(owns)}. ${cap(shops)}. Would stretch to about ${eur(budget!)} for this kind of thing.`
      : `${who}. Not looking for this: ${drift}. ${cap(shops)}.`;
    out.push({ id: `h${i + 1}`, in_market: !!bt, buyer_type_id: bt?.id ?? null, segment: bt?.label ?? "not in the market", age, job, income, country, owns, shops, budget_cents: budget, backstory });
  }
  return out;
}
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** The shelf one person sees: all live versions in an order that depends on the person (position is logged). */
export function shuffledShelf(variants: Variant[], human_id: string, seed: number): Variant[] {
  const r = rng(hash(`shelf:${seed}:${human_id}`));
  const a = [...variants];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// ---- pass 1: the person reacts in their own words ----

export const REACT_SYSTEM = `You play one real person who has just landed on an online shop page. You are not an assistant and not a shopping agent: you are this person, with this life and this money.
Answer in the first person, 2 or 3 short plain sentences: what you think when you see it, and what you actually do next (buy one of them right now, keep it in mind for later, or leave).
Be true to the person. Most people who look at a shop page leave without buying, and people who already have something that works rarely replace it.
The shop is running a price test: the prices you see were assigned at random from several test prices. A price here tells you nothing about quality, about what other shops charge, or about who the product is for. Judge the product as described, and the price only as money out of your pocket.
Answer in English. No lists, no headings, no JSON.`;

export function reactPrompt(h: Human, shelf: Variant[]): string {
  const items = shelf.map((v, i) => `${i + 1}. "${v.title}" at ${eur(v.price_cents)}\n   ${v.pitch}${v.audience ? `\n   For: ${v.audience}` : ""}`);
  return `You are: ${h.backstory}\n\nOn the page${shelf.length > 1 ? ` (${shelf.length} options)` : ""}:\n${items.join("\n")}\n\nWhat goes through your head, and what do you do?`;
}

// ---- pass 2: map the free text to an intent, quoting the span ----

export const MAP_SYSTEM = `You code survey answers. You get a shopper's free-text reaction to a shop page with numbered options. Decide what the shopper does:
"buy" = they say they purchase one option now. "consider" = interested but not buying now (saving it, comparing, waiting, asking someone). "pass" = they leave or are not interested.
If in doubt between two, choose the less committed one. Quote the exact words from the reaction that show it.
Reply with JSON: {"decision": "buy" | "consider" | "pass", "option": <the option number the decision is about, or null>, "span": "<exact words copied from the reaction>"}`;

export const mapPrompt = (reaction: string, shelfSize: number) => `Options on the page: ${shelfSize}.\nReaction:\n"""${reaction}"""`;

export type Mapped = { decision: Intent; option: number | null; span: string; span_ok: boolean };

const squash = (s: string) => s.toLowerCase().replace(/[“”"'‘’]/g, "").replace(/\s+/g, " ").trim();

/** Validate the mapper's answer against the reaction: a decision we know, an option on the shelf, a span that is in the text. */
export function checkMapped(raw: unknown, reaction: string, shelfSize: number): Mapped | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  const d = String(o.decision ?? "").toLowerCase().trim();
  if (d !== "buy" && d !== "consider" && d !== "pass") return null;
  const n = typeof o.option === "number" ? o.option : typeof o.option === "string" && /^\d+$/.test(o.option) ? Number(o.option) : null;
  const option = n !== null && Number.isInteger(n) && n >= 1 && n <= shelfSize ? n : shelfSize === 1 && d !== "pass" ? 1 : null;
  const span = typeof o.span === "string" ? o.span.trim() : "";
  const span_ok = span.length >= 3 && squash(reaction).includes(squash(span));
  // A purchase needs a product: "buy" with no option on a shelf of several is recorded as considering.
  return { decision: d === "buy" && option === null ? "consider" : d, option: d === "pass" ? null : option, span, span_ok };
}

/** Offline stand-in for both passes (fixture mode and tests): affordability and need decide; the text says what happened. */
export function offlineReact(h: Human, shelf: Variant[], seed: number): { reaction: string; mapped: Mapped } {
  const r = rng(hash(`offline:${seed}:${h.id}`));
  if (!h.in_market || h.budget_cents === null) {
    const reaction = "Not something I need. I close the tab and move on.";
    return { reaction, mapped: { decision: "pass", option: null, span: "I close the tab and move on", span_ok: true } };
  }
  let best = 0, bestScore = -1;
  shelf.forEach((v, i) => {
    const s = 1 / (1 + (v.price_cents / h.budget_cents!) ** 3);
    if (s > bestScore) { bestScore = s; best = i; }
  });
  const v = shelf[best];
  const have = h.owns.startsWith("already") ? 0.25 : h.owns.startsWith("has an older") ? 0.6 : 1;
  const p = 0.35 * bestScore * have;
  const u = r();
  if (u < p) {
    const reaction = `${eur(v.price_cents)} is within what I would pay and it does what I need. I buy option ${best + 1} now.`;
    return { reaction, mapped: { decision: "buy", option: best + 1, span: `I buy option ${best + 1} now`, span_ok: true } };
  }
  if (u < p + 0.25 * bestScore) {
    const reaction = `Option ${best + 1} looks useful, but I want to compare first. I save it for later.`;
    return { reaction, mapped: { decision: "consider", option: best + 1, span: "I save it for later", span_ok: true } };
  }
  const reaction = v.price_cents > h.budget_cents ? `${eur(v.price_cents)} is more than I would spend on this. I leave.` : "What I have works well enough. I leave.";
  return { reaction, mapped: { decision: "pass", option: null, span: "I leave", span_ok: true } };
}

// ---- the panel ----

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

export type PanelInput = { variants: Variant[]; buyer_types: BuyerType[]; n?: number; seed?: number; offline?: boolean; in_market?: number };

/** The engine the panel runs on. One engine on purpose: the calibration is fitted per engine (PriceBench: price
 *  response "must be measured per LLM"), and this is the engine it was fitted on. */
export const PANEL_ENGINE = "claude-haiku-5-5";

/** Run the synthetic-human panel on a shelf of versions. Two calls per person (react, then map); one retry each. */
export async function runPanel(input: PanelInput): Promise<PanelResult> {
  const t0 = Date.now();
  const seed = input.seed ?? 1;
  const humans = sampleHumans(input.buyer_types, input.n ?? 120, seed, input.in_market ?? IN_MARKET);
  let calls = 0, lastError = "";
  const one = async (h: Human): Promise<HumanRow | null> => {
    const shelf = shuffledShelf(input.variants, h.id, seed);
    let reaction = "", mapped: Mapped | null = null;
    if (input.offline) {
      ({ reaction, mapped } = offlineReact(h, shelf, seed));
    } else {
      for (let a = 0; a < 2 && !reaction; a++) {
        calls++;
        try {
          reaction = (await complete({ system: REACT_SYSTEM, prompt: reactPrompt(h, shelf), model: "fast", maxTokens: 400, tag: "humans.react" })).trim();
        } catch (e) { lastError = String(e).slice(0, 160); }
      }
      if (!reaction) return null;
      for (let a = 0; a < 2 && !mapped; a++) {
        calls++;
        try {
          mapped = checkMapped(await completeJson({ system: MAP_SYSTEM, prompt: mapPrompt(reaction, shelf.length), model: "fast", maxTokens: 500, tag: "humans.map" }), reaction, shelf.length);
        } catch (e) { lastError = String(e).slice(0, 160); }
      }
      if (!mapped) return null;
    }
    const v = mapped.option ? shelf[mapped.option - 1] : null;
    return {
      human_id: h.id, engine: input.offline ? "offline" : PANEL_ENGINE, backstory: h.backstory, in_market: h.in_market,
      shelf: shelf.map((s, i) => ({ variant_id: s.id, position: i + 1, price_cents: s.price_cents })),
      variant_id: v?.id ?? null, position: mapped.option, price_cents: v?.price_cents ?? null,
      decision: mapped.decision, reason: reaction, span: mapped.span, span_ok: mapped.span_ok,
    };
  };
  const got = await mapLimit(humans, Number(process.env.SIM_CONCURRENCY ?? 8) || 8, one);
  const rows = got.filter((x): x is HumanRow => !!x);
  return { rows, n: rows.length, skipped: got.length - rows.length, last_error: lastError || undefined, calls, ms: Date.now() - t0, engine: input.offline ? "offline" : PANEL_ENGINE, origin: input.offline ? "offline" : "live" };
}
