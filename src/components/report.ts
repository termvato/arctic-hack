// The per-idea prediction report behind the Results sheet: pure functions over the selected idea's stored state, so
// every number on the sheet (and in "Copy as text") is computed here and unit tested in report.test.ts.
// Structure: prediction (verdict, outcome), evidence (price, who buys, crowd vs pilot, learning), dissent (refusals in
// the agents' own words, what could make this wrong).
import type { AgentDecision } from "@/buyers/agent";
import type { AppState, BuyerType, Twin, Variant } from "@/contracts";
import { calibration, gapText, type Calibration } from "@/world/calibration";
import { REAL } from "@/world/real";
import { byModel, MODELS } from "./ByModel";
import { CLEAR_WINNER, pickWinner } from "./Decision";
import { fmtEur } from "./Label";
import type { SimRun } from "./market";
import { aliveTwins, fitTerms, predictAt } from "./twinCurve";

/** k of n with a 95% Wilson interval. */
export type Rate = { k: number; n: number; rate: number; lo: number; hi: number };

export function wilson(k: number, n: number, z = 1.96): Rate {
  if (n <= 0) return { k, n, rate: 0, lo: 0, hi: 0 };
  const p = Math.min(1, k / n), z2 = z * z;
  const mid = (p + z2 / (2 * n)) / (1 + z2 / n);
  const half = (z * Math.sqrt((p * (1 - p)) / n + z2 / (4 * n * n))) / (1 + z2 / n);
  return { k, n, rate: p, lo: Math.max(0, mid - half), hi: Math.min(1, mid + half) };
}

export const pct = (p: number) => `${Math.round(p * 100)}%`;
export const rateText = (r: Rate) => `${r.k}/${r.n} ${pct(r.rate)} [${Math.round(r.lo * 100)}-${Math.round(r.hi * 100)}%]`;
const perVisitText = (cents: number) => `€${(cents / 100).toFixed(2)}`;
const quote = (s: string) => `“${s}”`;

// ---- 1 + 2: verdict and predicted launch outcome ----

/** The twin's weighted mean buy rate for one version at its price. */
export function twinBelief(v: Variant, twins: Twin[], buyerTypes: BuyerType[]): number | null {
  const alive = aliveTwins(twins);
  if (!alive.length || !buyerTypes.length) return null;
  const terms = fitTerms(v, buyerTypes);
  return alive.reduce((a, { t, w }) => a + w * predictAt(t.params, v.product_type, v.price_cents, terms), 0);
}

/** Before any visit: the version with the highest predicted revenue per visit, and the weighted share of the twin's
 * demand curves under which it is the best. Falls back to the scored `sim.p_buy` when the twin cannot be evaluated. */
export function twinPick(variants: Variant[], twins: Twin[], buyerTypes: BuyerType[]): { v: Variant; p: number; perVisit: number; sure: number } | null {
  if (!variants.length) return null;
  const alive = aliveTwins(twins);
  if (alive.length && buyerTypes.length) {
    const terms = variants.map((v) => fitTerms(v, buyerTypes));
    const wins = variants.map(() => 0), mean = variants.map(() => 0);
    for (const { t, w } of alive) {
      let best = 0, bestR = -1;
      variants.forEach((v, j) => {
        const p = predictAt(t.params, v.product_type, v.price_cents, terms[j]);
        mean[j] += w * p;
        if (v.price_cents * p > bestR) { bestR = v.price_cents * p; best = j; }
      });
      wins[best] += w;
    }
    const j = mean.reduce((b, p, i) => (variants[i].price_cents * p > variants[b].price_cents * mean[b] ? i : b), 0);
    return { v: variants[j], p: mean[j], perVisit: variants[j].price_cents * mean[j], sure: wins[j] };
  }
  const scored = variants.filter((v) => v.sim);
  if (!scored.length) return null;
  const v = scored.reduce((b, x) => (x.price_cents * x.sim!.p_buy > b.price_cents * b.sim!.p_buy ? x : b));
  return { v, p: v.sim!.p_buy, perVisit: v.price_cents * v.sim!.p_buy, sure: 0 };
}

// ---- 3: price ----

export type PricePoint = { price_cents: number; visits: Rate; perVisit: number; versions: number };
export type PriceResult = { points: PricePoint[]; best: PricePoint | null; peakNotFound: boolean };

/** Buy rate and revenue per visit at each price this idea was piloted at (versions at one price pooled). */
export function priceCurve(variants: Variant[], salesBy: Map<string, number>, revenueBy: Map<string, number>, viewsBy: Map<string, number>): PriceResult {
  const by = new Map<number, { n: number; k: number; cents: number; versions: number }>();
  for (const v of variants) {
    const n = viewsBy.get(v.id) ?? 0;
    if (!n) continue;
    const g = by.get(v.price_cents) ?? { n: 0, k: 0, cents: 0, versions: 0 };
    g.n += n;
    g.k += Math.min(salesBy.get(v.id) ?? 0, n);
    g.cents += revenueBy.get(v.id) ?? 0;
    g.versions++;
    by.set(v.price_cents, g);
  }
  const points = [...by].sort((a, b) => a[0] - b[0]).map(([price_cents, g]) => ({ price_cents, visits: wilson(g.k, g.n), perVisit: g.cents / g.n, versions: g.versions }));
  if (!points.length) return { points, best: null, peakNotFound: false };
  const top = points.reduce((b, p) => (p.perVisit > b.perVisit ? p : b));
  const best = top.perVisit > 0 ? top : null;
  return { points, best, peakNotFound: !!best && points.length > 1 && best === points[points.length - 1] };
}

// ---- 4: who buys and who refuses ----

export const engineName = (e: string | undefined) => (e ? (MODELS.find((m) => m.engine === e)?.label ?? e) : "model not logged");

export type GroupRow = { key: string; label: string; kind: "human" | "agent" | null; rate: Rate };

/** Decisions that are a buyer's answer; `error:` rows are failed model calls. */
export const usable = (ds: AgentDecision[]) => ds.filter((d) => !d.reason.trim().toLowerCase().startsWith("error:"));

/** Buy decisions per buyer type (the persona label, "label (human|agent)"), most visits first. */
export function byBuyerType(ds: AgentDecision[]): GroupRow[] {
  const by = new Map<string, { n: number; k: number }>();
  for (const d of usable(ds)) {
    const g = by.get(d.persona) ?? { n: 0, k: 0 };
    g.n++;
    if (d.buy) g.k++;
    by.set(d.persona, g);
  }
  return [...by].map(([key, g]) => {
    const m = key.match(/^(.*?)\s*\((human|agent)\)\s*$/i);
    return { key, label: m ? m[1] : key, kind: m ? (m[2].toLowerCase() as "human" | "agent") : null, rate: wilson(g.k, g.n) };
  }).sort((a, b) => b.rate.n - a.rate.n || a.label.localeCompare(b.label));
}

/** Buy decisions per model: the four buyer models from ByModel's `byModel`, with an interval per row. */
export function modelRows(ds: AgentDecision[], variants: Variant[]): { rows: GroupRow[]; headline: string } {
  const m = byModel(ds, variants);
  return { rows: m.models.map((x) => ({ key: x.engine, label: x.label, kind: null, rate: wilson(x.bought, x.visits) })), headline: m.headline };
}

// Keyword groups, checked in order; rough by design (the same grouping as docs/AGENT_FINDINGS.md section 5).
const REASONS: [string, RegExp][] = [
  ["can do it myself", /\b(myself|my own|build (it|one)|diy|in a script|i can (compute|make|write|build|do)|already have)\b/i],
  ["no use for it now", /\b(right now|this week|not (running|planning|working)|no (current )?need|don't need|do not need|no use|not relevant|not part of|unrelated|doesn't (fit|match)|does not (fit|match)|not (my|our) (task|focus)|planned)\b/i],
  ["price too steep", /(€|\bprice\b|\bexpensive\b|\bcosts?\b|\bbudget\b|\btoo much\b|\bsteep\b|\bafford|\bpricey\b|\bworth\b)/i],
  ["can't verify it", /\b(verify|trust|unclear|vague|unproven|no reviews|no proof|sample|evidence)\b/i],
];

export function refusalReason(text: string): string {
  for (const [label, re] of REASONS) if (re.test(text)) return label;
  return "other reasons";
}

export type Refusal = { reason: string; count: number; share: number; quote: { text: string; persona: string; engine: string } };

/** The most common refusal reasons, each with one verbatim agent quote (the shortest readable one). */
export function topRefusals(ds: AgentDecision[], max = 3): Refusal[] {
  const no = usable(ds).filter((d) => !d.buy && d.reason.trim());
  const by = new Map<string, AgentDecision[]>();
  for (const d of no) {
    const r = refusalReason(d.reason);
    by.set(r, [...(by.get(r) ?? []), d]);
  }
  return [...by]
    .sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]))
    .slice(0, max)
    .map(([reason, rows]) => {
      const q = [...rows].sort((a, b) => (a.reason.length >= 40 ? 0 : 1) - (b.reason.length >= 40 ? 0 : 1) || a.reason.length - b.reason.length)[0];
      return { reason, count: rows.length, share: rows.length / no.length, quote: { text: q.reason.trim(), persona: q.persona.replace(/\s*\((human|agent)\)\s*$/i, ""), engine: engineName(q.engine) } };
    });
}

/** Buy rates per model whose 95% intervals do not overlap (at least 10 decisions each). */
export function modelSpread(rows: GroupRow[]): { low: GroupRow; high: GroupRow } | null {
  const big = rows.filter((r) => r.rate.n >= 10);
  if (big.length < 2) return null;
  const low = big.reduce((a, b) => (b.rate.rate < a.rate.rate ? b : a)), high = big.reduce((a, b) => (b.rate.rate > a.rate.rate ? b : a));
  return low.rate.hi < high.rate.lo ? { low, high } : null;
}

// ---- 5: simulated crowd vs pilot ----

export type CrowdRow = { v: Variant; crowd: { views: number; buys: number; rate: number }; pilot: Rate | null; disagree: boolean };
export type CrowdResult = {
  personas: number;
  generation: number;
  rows: CrowdRow[];
  crowd: { views: number; buys: number };
  pilot: Rate | null;
  crowdLeader: Variant | null;
  pilotLeader: Variant | null;
  agree: boolean | null; // null = no pilot visits on the crowd's versions yet
};

/** The 120-persona crowd's buy rate on each version it saw, against what agent buyers then did on the same version.
 * A version disagrees when the crowd's rate is outside the agent interval (5+ visits). Leaders by revenue per view. */
export function crowdVsPilot(sim: SimRun | null | undefined, variants: Variant[], salesBy: Map<string, number>, viewsBy: Map<string, number>): CrowdResult | null {
  if (!sim) return null;
  const byId = new Map(variants.map((v) => [v.id, v]));
  const rows: CrowdRow[] = sim.per_variant.filter((p) => p.views > 0 && byId.has(p.variant_id)).map((p) => {
    const v = byId.get(p.variant_id)!, n = viewsBy.get(v.id) ?? 0;
    const pilot = n ? wilson(Math.min(salesBy.get(v.id) ?? 0, n), n) : null;
    const rate = p.buys / p.views;
    return { v, crowd: { views: p.views, buys: p.buys, rate }, pilot, disagree: !!pilot && pilot.n >= 5 && (rate < pilot.lo || rate > pilot.hi) };
  });
  const lead = (xs: CrowdRow[], f: (r: CrowdRow) => number) => (xs.length ? xs.reduce((a, b) => (f(b) > f(a) ? b : a)).v : null);
  const piloted = rows.filter((r) => r.pilot && r.pilot.n >= 3);
  // Leaders and totals compare the same versions: the ones agent buyers visited.
  const crowdLeader = lead(piloted.length ? piloted : rows, (r) => r.v.price_cents * r.crowd.rate);
  const pilotLeader = lead(piloted, (r) => r.v.price_cents * r.pilot!.rate);
  const visited = rows.filter((r) => r.pilot);
  const both = visited.length ? visited : rows;
  const pn = visited.reduce((a, r) => a + r.pilot!.n, 0), pk = visited.reduce((a, r) => a + r.pilot!.k, 0);
  return {
    personas: new Set(sim.per_persona.map((p) => p.persona_id)).size,
    generation: sim.generation,
    rows,
    crowd: { views: both.reduce((a, r) => a + r.crowd.views, 0), buys: both.reduce((a, r) => a + r.crowd.buys, 0) },
    pilot: pn ? wilson(pk, pn) : null,
    crowdLeader,
    pilotLeader,
    agree: piloted.length ? crowdLeader?.id === pilotLeader?.id && !rows.some((r) => r.disagree) : null,
  };
}

// ---- 6: how much the model learned ----

export type GenRow = { generation: number; visits: number; predicted: number; actual: number; gapSe: number | null };

/** Predicted against actual sales per generation (new visits only) from the cumulative calibration points. */
export function perGeneration(c: Calibration): GenRow[] {
  return c.points.map((q, i) => {
    const b = i ? c.points[i - 1] : { views: 0, predicted: 0, actual: 0, variance: 0 };
    const predicted = q.predicted - b.predicted, actual = q.actual - b.actual, variance = q.variance - b.variance;
    return { generation: q.generation, visits: q.views - b.views, predicted, actual, gapSe: variance > 0 ? (actual - predicted) / Math.sqrt(variance) : null };
  });
}

// ---- the whole report ----

export type ReportInput = { state: AppState | null; treeId: string | undefined; decisions: AgentDecision[]; sim?: SimRun | null };

export type Report = {
  idea: string;
  generation: number;
  hasPilot: boolean;
  verdict: { title: string; price_cents: number; sure: number; clear: boolean; source: "pilot" | "twin" } | null;
  agent: { visits: number; orders: number; revenue: number; perVisit: number; rate: Rate; lead: Rate | null; leadPerVisit: number | null } | null;
  twin: { p: number; perVisit: number } | null;
  human: { per1000: number; fromPilot: boolean };
  price: PriceResult;
  buyerTypes: GroupRow[];
  models: { rows: GroupRow[]; headline: string };
  decisions: number;
  refusals: Refusal[];
  crowd: CrowdResult | null;
  learn: { calibration: Calibration; gens: GenRow[]; text: string; before: number | null; after: number | null; observed: Rate | null; curves: { alive: number; total: number } };
  kills: number;
  risks: string[];
};

export function buildReport({ state, treeId, decisions, sim }: ReportInput): Report | null {
  const tree = state?.trees.find((t) => t.id === treeId);
  if (!state || !tree) return null;
  const need = state.needs.find((n) => n.tree_id === tree.id);
  const variants = state.variants.filter((v) => v.tree_id === tree.id);
  const ids = new Set(variants.map((v) => v.id));
  const twins = state.twins.filter((t) => t.tree_id === tree.id);
  const buyerTypes = state.buyer_types.filter((b) => b.need_id === need?.id);
  const reports = state.reports.filter((r) => r.tree_id === tree.id);
  const salesBy = new Map<string, number>(), revenueBy = new Map<string, number>(), viewsBy = new Map<string, number>();
  // The agent market counts agent-buyer visits and orders only (QR-link orders are human). Older states and the
  // fixture do not tag their visits as agent ones; they are counted whole, as on the rest of the dashboard.
  const agentOnly = state.exposures.some((e) => e.source === "agent" && ids.has(e.variant_id));
  const mine = <T extends { source: "human" | "agent" }>(xs: T[]) => (agentOnly ? xs.filter((x) => x.source === "agent") : xs);
  for (const s of mine(state.sales)) {
    salesBy.set(s.variant_id, (salesBy.get(s.variant_id) ?? 0) + 1);
    revenueBy.set(s.variant_id, (revenueBy.get(s.variant_id) ?? 0) + s.amount_cents);
  }
  for (const e of mine(state.exposures)) viewsBy.set(e.variant_id, (viewsBy.get(e.variant_id) ?? 0) + e.views);
  // Same pooled agent rate as the dashboard's Launch card, so the two never disagree.
  const allViews = state.exposures.reduce((a, e) => a + e.views, 0);
  const agentMean = allViews ? state.sales.length / allViews : 0.3;

  const sum = (m: Map<string, number>) => variants.reduce((a, v) => a + (m.get(v.id) ?? 0), 0);
  const visits = sum(viewsBy), orders = variants.reduce((a, v) => a + Math.min(salesBy.get(v.id) ?? 0, viewsBy.get(v.id) ?? 0), 0), revenue = sum(revenueBy);
  const hasPilot = visits > 0;
  const pick = pickWinner(variants, salesBy, viewsBy, agentMean);
  const shelf = variants.filter((v) => v.generation === tree.generation && v.status !== "dead");
  const tp = twinPick(shelf.filter((v) => v.status === "live").length ? shelf.filter((v) => v.status === "live") : shelf.length ? shelf : variants, twins, buyerTypes);

  const verdict = pick
    ? { title: pick.v.title, price_cents: pick.v.price_cents, sure: pick.sure, clear: pick.sure >= CLEAR_WINNER, source: "pilot" as const }
    : tp ? { title: tp.v.title, price_cents: tp.v.price_cents, sure: tp.sure, clear: tp.sure >= CLEAR_WINNER, source: "twin" as const } : null;
  const leadV = pick?.v ?? tp?.v ?? null;
  const human = pick ? { per1000: Math.round(pick.real * 1000), fromPilot: true } : { per1000: Math.round(REAL.conversion * 1000), fromPilot: false };
  const agent = hasPilot
    ? { visits, orders, revenue, perVisit: revenue / visits, rate: wilson(orders, visits), lead: pick ? wilson(pick.k, pick.n) : null, leadPerVisit: pick ? (revenueBy.get(pick.v.id) ?? 0) / pick.n : null }
    : null;

  const ds = decisions.filter((d) => d.tree_id === tree.id && ids.has(d.variant_id));
  const models = modelRows(ds, variants);
  const c = calibration(reports);
  const leadN = leadV ? viewsBy.get(leadV.id) ?? 0 : 0;
  const learn = {
    calibration: c,
    gens: perGeneration(c),
    text: gapText(c),
    before: leadV?.sim?.p_buy ?? null,
    after: leadV ? twinBelief(leadV, twins, buyerTypes) : null,
    observed: leadV && leadN ? wilson(Math.min(salesBy.get(leadV.id) ?? 0, leadN), leadN) : null,
    curves: { alive: twins.filter((t) => t.alive).length, total: twins.length },
  };
  const r: Report = {
    idea: need?.text ?? tree.title,
    generation: tree.generation,
    hasPilot,
    verdict,
    agent,
    twin: tp ? { p: tp.p, perVisit: tp.perVisit } : null,
    human,
    price: priceCurve(variants, salesBy, revenueBy, viewsBy),
    buyerTypes: byBuyerType(ds),
    models,
    decisions: usable(ds).length,
    refusals: topRefusals(ds),
    crowd: crowdVsPilot(sim, variants, salesBy, viewsBy),
    learn,
    kills: new Set(reports.flatMap((x) => x.killed)).size,
    risks: [],
  };
  r.risks = risks(r);
  return r;
}

/** What could make this wrong, from the data only: one honest line each, with its number. */
export function risks(r: Report): string[] {
  const out: string[] = [];
  if (!r.hasPilot) return out;
  const lead = r.agent?.lead;
  if (lead && lead.n < 30) out.push(`Few visits: the leading version has ${lead.n} agent-buyer visits; its buy rate could be anywhere from ${pct(lead.lo)} to ${pct(lead.hi)}.`);
  else if (r.agent && r.agent.visits < 100) out.push(`Few visits: ${r.agent.visits} agent-buyer visits on this idea in total.`);
  if (r.verdict && !r.verdict.clear) out.push(`No clear winner: the leader is ahead in only ${pct(r.verdict.sure)} of draws.`);
  if (r.kills === 0) out.push(`No kills: no version has been killed yet over ${r.learn.gens.length} judged generation${r.learn.gens.length === 1 ? "" : "s"}, so selection has not been tested on this idea.`);
  const spread = modelSpread(r.models.rows);
  if (r.models.headline.startsWith("Models disagree")) out.push(`${r.models.headline}.`);
  else if (spread) out.push(`Models disagree: ${spread.low.label} bought ${pct(spread.low.rate.rate)} of visits (${spread.low.rate.n}), ${spread.high.label} ${pct(spread.high.rate.rate)} (${spread.high.rate.n}); intervals do not overlap.`);
  if (r.price.peakNotFound && r.price.best) out.push(`Peak not found: revenue per visit is still rising at ${fmtEur(r.price.best.price_cents)}, the highest price tested.`);
  if (r.price.points.length === 1) out.push(`One price only: every piloted version costs ${fmtEur(r.price.points[0].price_cents)}, so the price is not tested.`);
  if (r.crowd?.agree === false) out.push(`The simulated crowd disagrees with agent buyers on ${r.crowd.rows.filter((x) => x.disagree).length || "the leading"} version${r.crowd.rows.filter((x) => x.disagree).length === 1 ? "" : "s"}.`);
  const z = r.learn.calibration.gap_se;
  if (z != null && Math.abs(z) >= 2) out.push(`The market twin is off: ${r.learn.text}.`);
  out.push(`The human number is modelled: about ${r.human.per1000} in 1,000 uses the recorded ${(REAL.conversion * 100).toFixed(2)}% conversion of 1.6M REES46 sessions for the level and agent buyers for the ranking; that ranking transfer is untested.`);
  if (r.agent) out.push(`Agents are not humans: agent buyers bought ${pct(r.agent.rate.rate)} of visits; recorded human shoppers convert at ${(REAL.conversion * 100).toFixed(2)}%.`);
  return out;
}

const AFTER = "After the first pilot.";

/** The report as plain text, for "Copy as text". */
export function reportText(r: Report): string {
  const L: string[] = [];
  const h = (s: string) => L.push("", s);
  L.push(`Primordial prediction report: ${r.idea}`, `Generation ${r.generation}. Agent market = measured (CREEM test-mode orders from agent buyers); human market = modelled.`);
  h("1. Verdict");
  if (!r.verdict) L.push("No version to launch yet.");
  else if (r.verdict.source === "twin") L.push(`Market twin's pick, before any visit: ${r.verdict.title} at ${fmtEur(r.verdict.price_cents)}. ${pct(r.verdict.sure)} of the twin's demand curves rank it first; not yet tested.`);
  else L.push(`${r.verdict.clear ? "Launch" : "No clear winner yet. Leading"}: ${r.verdict.title} at ${fmtEur(r.verdict.price_cents)}. Ahead in ${pct(r.verdict.sure)} of draws from agent-buyer visits.`);
  h("2. Predicted launch outcome");
  if (r.agent) {
    L.push(`Agent market (measured): ${r.agent.visits} visits, ${r.agent.orders} test-mode orders, buy rate ${rateText(r.agent.rate)}, ${perVisitText(r.agent.perVisit)} per agent visit.`);
    if (r.agent.lead && r.verdict) L.push(`  Leading version: ${rateText(r.agent.lead)}${r.agent.leadPerVisit != null ? `, ${perVisitText(r.agent.leadPerVisit)} per agent visit` : ""}.`);
  } else if (r.twin) L.push(`Agent market (market twin prediction, no visits yet): ${pct(r.twin.p)} buy rate, ${perVisitText(r.twin.perVisit)} per agent visit.`);
  L.push(`Human market (modelled): about ${r.human.per1000} in 1,000 visitors would buy${r.human.fromPilot ? "" : " (recorded shop conversion; this idea's position is known after the first pilot)"}.`);
  h("3. Price");
  if (!r.hasPilot) L.push(AFTER);
  else {
    for (const p of r.price.points) L.push(`${fmtEur(p.price_cents)}: ${rateText(p.visits)}, ${perVisitText(p.perVisit)} per visit (n = ${p.visits.n}).`);
    if (r.price.peakNotFound) L.push(`Peak not found: test higher prices.`);
    else if (r.price.best) L.push(`Best price found: ${fmtEur(r.price.best.price_cents)}.`);
  }
  h("4. Who buys and who refuses");
  if (!r.hasPilot) L.push(AFTER);
  else if (!r.decisions) L.push("No agent-buyer decisions logged for this idea.");
  else {
    L.push("By buyer type:", ...r.buyerTypes.map((b) => `  ${b.label}${b.kind ? ` (${b.kind})` : ""}: ${rateText(b.rate)}`));
    L.push("By model:", ...r.models.rows.map((m) => `  ${m.label}: ${m.rate.n ? rateText(m.rate) : "no visits"}`));
    L.push(`  ${r.models.headline}`);
    if (r.refusals.length) L.push("Why they refuse:", ...r.refusals.map((x) => `  ${x.reason}, ${x.count}: ${quote(x.quote.text)} (${x.quote.persona}, ${x.quote.engine})`));
  }
  h("5. Simulated crowd vs pilot");
  if (!r.hasPilot) L.push(AFTER);
  else if (!r.crowd) L.push("The simulated crowd has not been run on this idea yet.");
  else {
    L.push(`${r.crowd.personas} simulated personas, generation ${r.crowd.generation}: crowd bought ${r.crowd.crowd.buys} of ${r.crowd.crowd.views} views; agent buyers ${r.crowd.pilot ? rateText(r.crowd.pilot) : "not yet"} on the same versions.`);
    for (const x of r.crowd.rows) L.push(`  ${x.v.title} ${fmtEur(x.v.price_cents)}: crowd ${x.crowd.buys}/${x.crowd.views} ${pct(x.crowd.rate)}, agent buyers ${x.pilot ? rateText(x.pilot) : "no visits"}${x.disagree ? " (disagree)" : ""}`);
    L.push(crowdLine(r.crowd));
  }
  h("6. How much the model learned");
  if (!r.learn.gens.length) L.push(AFTER);
  else {
    for (const g of r.learn.gens) L.push(`  Gen ${g.generation}: ${g.visits} visits, ${g.predicted.toFixed(1)} predicted, ${g.actual} actual${g.gapSe != null ? ` (${g.gapSe >= 0 ? "+" : ""}${g.gapSe.toFixed(1)} SE)` : ""}`);
    const c = r.learn.calibration;
    L.push(`Cumulative: ${c.predicted.toFixed(1)} predicted, ${c.actual} actual over ${c.views} visits: ${r.learn.text}.`);
    if (r.learn.before != null || r.learn.after != null) L.push(`Twin's belief for the leading version: ${r.learn.before != null ? pct(r.learn.before) : "–"} before visits → ${r.learn.after != null ? pct(r.learn.after) : "–"} now${r.learn.observed ? `; agent buyers: ${rateText(r.learn.observed)}` : ""}. ${r.learn.curves.alive} of ${r.learn.curves.total} demand curves alive.`);
  }
  h("7. What could make this wrong");
  if (!r.hasPilot) L.push(AFTER);
  else L.push(...r.risks.map((x) => `- ${x}`));
  h("8. How we know the method works (track record, not about this idea)");
  L.push("Launch rule on recorded purchase data (REES46) and a blind backtest on 19 real launches: see the Results sheet.");
  return L.join("\n");
}

export function crowdLine(c: CrowdResult): string {
  if (c.agree == null) return "No agent-buyer visits on the crowd's versions yet.";
  if (c.agree) return `They agree: both rank ${c.pilotLeader?.title ?? "the same version"} first.`;
  const n = c.rows.filter((x) => x.disagree).length;
  const lead = c.crowdLeader && c.pilotLeader && c.crowdLeader.id !== c.pilotLeader.id ? `the crowd favoured ${c.crowdLeader.title} (${fmtEur(c.crowdLeader.price_cents)}), agent buyers ${c.pilotLeader.title} (${fmtEur(c.pilotLeader.price_cents)})` : "";
  return `They disagree: ${[lead, n ? `on ${n} version${n === 1 ? "" : "s"} the crowd's rate is outside the agent interval` : ""].filter(Boolean).join("; ")}.`;
}
