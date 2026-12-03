import { expect, test } from "vitest";
import { REAL, realRate } from "./real";
import { BuyerType as BuyerTypeSchema, Twin as TwinSchema, type BuyerType, type GenerationReport, type Exposure, type Need, type Sale, type Twin, type Variant } from "@/contracts";
import {
  calibration,
  gapText,
  pooledLevel,
  allocateVisits,
  budgetsForOffer,
  startLevel,
  BLIND_TREE_ID,
  sampleTwins,
  N_TWINS,
  PRODUCT_TYPES,
  conformalBand,
  hash,
  lgamma,
  logBB,
  pickLive,
  liveCount,
  posterior,
  predict,
  rng,
  scoreWithObs,
  surprise,
  updateWithStats,
  worldLane,
} from "@/world";

const need = (id = "need-x"): Need => ({
  id,
  tree_id: "tree-x",
  text: "a Notion template for tracking freelance invoices",
  source_url: null,
  origin: "founder",
  created_at: "2026-12-03T10:00:00Z",
});

const variant = (i: number, price_cents: number, product_type: Variant["product_type"] = "template"): Variant => ({
  id: `v-${i}`,
  tree_id: "tree-x",
  need_id: "need-x",
  parent_id: null,
  generation: 0,
  product_type,
  title: `Invoice tracker ${i}`,
  pitch: "Simple, fast and trusted by freelancers.",
  price_cents,
  audience: "freelance designers",
  content_md: "",
  mutation: null,
  sim: null,
  status: "sim",
  creem_product_id: null,
  checkout_url: null,
});

const variants = Array.from({ length: 24 }, (_, i) => variant(i, 300 + 200 * i, PRODUCT_TYPES[i % PRODUCT_TYPES.length]));

test("mock build is deterministic and valid", async () => {
  const a = await worldLane.build(need());
  const b = await worldLane.build(need());
  expect(JSON.stringify(a)).toBe(JSON.stringify(b));
  expect(JSON.stringify((await worldLane.build(need("other"))).twins)).not.toBe(JSON.stringify(a.twins));
  a.buyer_types.forEach((x) => BuyerTypeSchema.parse(x));
  a.twins.forEach((x) => TwinSchema.parse(x));
  expect(a.buyer_types.reduce((s, x) => s + x.share, 0)).toBeCloseTo(1, 9);
  expect(new Set(a.buyer_types.map((x) => x.kind))).toEqual(new Set(["human", "agent"]));
  expect(a.twins).toHaveLength(N_TWINS);
  expect(a.twins.every((t) => t.alive && t.weight === 1 / N_TWINS)).toBe(true);
});

test("score is monotone decreasing in price", async () => {
  const { buyer_types, twins } = await worldLane.build(need());
  const prices = [100, 300, 500, 900, 1500, 2900, 5000, 9900, 20000];
  const scored = await worldLane.score(prices.map((p, i) => variant(i, p)), twins, buyer_types);
  for (const v of scored) {
    expect(v.sim!.p_buy).toBeGreaterThan(0);
    expect(v.sim!.p_buy).toBeLessThanOrEqual(1);
    expect(v.sim!.uncertainty).toBeGreaterThan(0);
  }
  for (let i = 1; i < scored.length; i++) expect(scored[i].sim!.p_buy).toBeLessThan(scored[i - 1].sim!.p_buy);
});

/** Synthetic reality from a "true" market: binomial sales on `views` per variant. */
function reality(truth: Record<string, number>, bts: BuyerType[], vs: Variant[], seed: number, views = 200): { sales: Sale[]; exposures: Exposure[] } {
  const r = rng(seed);
  const sales: Sale[] = [], exposures: Exposure[] = [];
  for (const v of vs) {
    const p = predict(truth, v, bts);
    exposures.push({ variant_id: v.id, source: "human", views });
    for (let k = 0; k < views; k++) if (r() < p) sales.push({ id: `s-${seed}-${v.id}-${k}`, variant_id: v.id, source: "human", amount_cents: v.price_cents, at: "2026-12-03T12:00:00Z" });
  }
  return { sales, exposures };
}

/** Weighted mean over alive twins of the mean |log(param / true param)|. */
function paramDistance(twins: Twin[], truth: Record<string, number>): number {
  const alive = twins.filter((t) => t.alive), wsum = alive.reduce((a, t) => a + t.weight, 0);
  const keys = Object.keys(truth);
  return alive.reduce((a, t) => a + (t.weight / wsum) * keys.reduce((b, k) => b + Math.abs(Math.log(t.params[k] / truth[k])), 0) / keys.length, 0);
}

test.each([3, 17, 31, 44])("update learns from reality (truth = twin %i): lower next-round error, survivors closer to truth", async (k) => {
  const { buyer_types, twins } = await worldLane.build(need());
  const truth = twins[k].params;
  const live = variants.filter((_, i) => i % 5 === 0); // the 5 launched variants, one per product type
  const round1 = reality(truth, buyer_types, live, 1 + k);

  const up = await worldLane.update({ twins, buyer_types, variants: live, ...round1, generation: 1 });
  expect(up.error).not.toBeNull();
  const alive = up.twins.filter((t) => t.alive);
  expect(alive).toHaveLength(N_TWINS);
  expect(alive.reduce((a, t) => a + t.weight, 0)).toBeCloseTo(1, 9);
  expect(up.twins.some((t) => t.died_generation === 1)).toBe(true);
  expect(alive.some((t) => t.born_generation === 1)).toBe(true);
  up.twins.forEach((t) => TwinSchema.parse(t));

  // Next round: children of the launched variants (same type, price moved), fresh sales.
  // Error with the updated twins < error with the prior twins, on the same data. 2000 views keeps binomial noise in the
  // observed rate (~0.005) below the prior's error; at 200 views the truth itself can score worse than a lucky prior.
  const next = live.map((v, j) => ({ ...v, id: `${v.id}-child`, generation: 1, parent_id: v.id, price_cents: Math.round(v.price_cents * (0.7 + 0.15 * j)) }));
  const round2 = reality(truth, buyer_types, next, 100 + k, 2000);
  const before = await worldLane.update({ twins, buyer_types, variants: next, ...round2, generation: 2 });
  const after = await worldLane.update({ twins: up.twins, buyer_types, variants: next, ...round2, generation: 2 });
  expect(after.error!).toBeLessThan(before.error!);
  // And against the true rates (no sampling noise), on all 24 variants.
  const trueErr = async (tw: Twin[]) =>
    (await worldLane.score(variants, tw, buyer_types)).reduce((a, v) => a + Math.abs(v.sim!.p_buy - predict(truth, v, buyer_types)), 0) / variants.length;
  expect(await trueErr(up.twins)).toBeLessThan(await trueErr(twins));
  expect(paramDistance(up.twins, truth)).toBeLessThan(paramDistance(twins, truth));
});

test("update with no views returns null error and unchanged twins", async () => {
  const { buyer_types, twins } = await worldLane.build(need());
  const res = await worldLane.update({ twins, buyer_types, variants, sales: [], exposures: [], generation: 1 });
  expect(res.error).toBeNull();
  expect(res.twins).toBe(twins);
});

// ---- v2: beta-binomial SMC, posterior, picker, surprise, conformal ----

/** Log loss per view of predicted rates on observed (k, n) (brief §5). */
function logLoss(scored: Variant[], obs: { sales: Sale[]; exposures: Exposure[] }): number {
  let num = 0, den = 0;
  for (const v of scored) {
    const n = obs.exposures.filter((e) => e.variant_id === v.id).reduce((a, e) => a + e.views, 0);
    const k = obs.sales.filter((s) => s.variant_id === v.id).length;
    const p = Math.min(1 - 1e-9, Math.max(1e-9, v.sim!.p_buy));
    num -= k * Math.log(p) + (n - k) * Math.log(1 - p);
    den += n;
  }
  return num / den;
}

const live5 = variants.filter((_, i) => i % 5 === 0);
const children = (vs: Variant[]) =>
  vs.map((v, j) => ({ ...v, id: `${v.id}-child`, generation: 1, parent_id: v.id, price_cents: Math.round(v.price_cents * (0.7 + 0.15 * j)) }));

test("lgamma and beta-binomial are exact on known values", () => {
  expect(lgamma(1)).toBeCloseTo(0, 12);
  expect(lgamma(5)).toBeCloseTo(Math.log(24), 12);
  expect(lgamma(0.5)).toBeCloseTo(0.5 * Math.log(Math.PI), 12);
  expect(lgamma(1000)).toBeCloseTo(5905.220423209181, 8);
  const total = Array.from({ length: 21 }, (_, k) => Math.exp(logBB(k, 20, 0.3, 30))).reduce((a, b) => a + b, 0);
  expect(total).toBeCloseTo(1, 10); // pmf sums to 1
  expect(logBB(10, 20, 0.5, 1e7)).toBeCloseTo(Math.log(184756) + 20 * Math.log(0.5), 4); // large kappa -> binomial
});

test.each([3, 17, 31, 44])("no collapse after 1000-view data (truth = twin %i): ESS > N/4, > 25 distinct alive, 3 generations", async (k) => {
  const { buyer_types, twins } = await worldLane.build(need());
  let tw = twins;
  for (let g = 1; g <= 3; g++) {
    const data = reality(twins[k].params, buyer_types, live5, 7 + k + 100 * g, 1000);
    const res = updateWithStats({ twins: tw, buyer_types, variants: live5, ...data, generation: g });
    tw = res.twins;
    expect(res.stats!.ess).toBeGreaterThan(N_TWINS / 4);
    expect(res.stats!.distinct).toBeGreaterThan(25);
    expect(tw.filter((t) => t.alive)).toHaveLength(N_TWINS);
    expect(tw.filter((t) => !t.alive).length).toBeLessThanOrEqual(100);
    expect(new Set(tw.map((t) => t.id)).size).toBe(tw.length);
    tw.forEach((t) => TwinSchema.parse(t));
  }
});

/** A market outside the prior box: every log-param pushed past ~2.3 prior sd, interest anywhere in 0.01..0.9. */
function outsideTruth(seed: number): Record<string, number> {
  const r = rng(hash(`outside:${seed}`));
  const sgn = () => (r() < 0.5 ? -1 : 1);
  const t: Record<string, number> = {
    wtp_scale: Math.exp(sgn() * (0.9 + 0.5 * r())),
    price_elasticity: 1.5 * Math.exp(sgn() * (0.7 + 0.3 * r())),
    interest_rate: Math.exp(Math.log(0.01) + r() * Math.log(90)),
  };
  for (const p of PRODUCT_TYPES) t[`aff_${p}`] = Math.exp(sgn() * (0.7 + 0.3 * r()));
  return t;
}

test("truth outside the prior: next-round log loss improves in at least 9 of 12 seeds", async () => {
  const { buyer_types, twins } = await worldLane.build(need());
  let wins = 0;
  for (let s = 0; s < 12; s++) {
    const truth = outsideTruth(s);
    const round1 = reality(truth, buyer_types, live5, 500 + s);
    const up = await worldLane.update({ twins, buyer_types, variants: live5, ...round1, generation: 1 });
    const next = children(live5);
    const round2 = reality(truth, buyer_types, next, 900 + s, 2000);
    const before = logLoss(await worldLane.score(next, twins, buyer_types), round2);
    const after = logLoss(await worldLane.score(next, up.twins, buyer_types), round2);
    if (after < before) wins++;
  }
  console.log(`outside-prior log-loss wins: ${wins}/12`);
  expect(wins).toBeGreaterThanOrEqual(9);
});

test("posterior: no data = twin mean; data pulls toward k/n, the twins worth at most 20 views", async () => {
  const { buyer_types, twins } = await worldLane.build(need());
  const v = variants[5];
  const prior = posterior(v, twins, buyer_types);
  const [scored] = await worldLane.score([v], twins, buyer_types);
  expect(scored.sim!.p_buy).toBeCloseTo(prior.mean, 12);
  expect(prior.lo).toBeLessThan(prior.mean);
  expect(prior.hi).toBeGreaterThan(prior.mean);
  expect(prior.kappa0).toBeLessThanOrEqual(20);
  const exposures: Exposure[] = [{ variant_id: v.id, source: "human", views: 200 }];
  const sales: Sale[] = Array.from({ length: 100 }, (_, i) => ({ id: `s${i}`, variant_id: v.id, source: "human", amount_cents: 1, at: "x" }));
  const [obs] = scoreWithObs([v], twins, buyer_types, sales, exposures);
  expect(Math.abs(obs.sim!.p_buy - 0.5)).toBeLessThanOrEqual(20 / 220 + 1e-9);
  expect(obs.sim!.uncertainty).toBeGreaterThan(0);
  expect(obs.sim!.uncertainty).toBeLessThan(0.06); // ~ 1.28 * sqrt(0.25 / 220)
});

test("surprise flags a market far from the twins, not one inside them", async () => {
  const { buyer_types, twins } = await worldLane.build(need());
  const near = reality(twins[17].params, buyer_types, live5, 3, 200);
  const farTruth: Record<string, number> = { ...twins[17].params, interest_rate: 0.95, wtp_scale: 5 };
  for (const p of PRODUCT_TYPES) farTruth[`aff_${p}`] = 3;
  const far = reality(farTruth, buyer_types, live5, 3, 200);
  const sNear = surprise(live5, twins, buyer_types, near.sales, near.exposures);
  const sFar = surprise(live5, twins, buyer_types, far.sales, far.exposures);
  expect(sNear.rows).toHaveLength(5);
  expect(sNear.rebuild).toBe(false);
  expect(sFar.rebuild).toBe(true);
});

test("pickLive: greedy slot 1, at most 2 per product_type, deterministic", async () => {
  const { buyer_types, twins } = await worldLane.build(need());
  // 12 templates priced near the revenue optimum would fill every slot without the type cap
  const pool = [...Array.from({ length: 12 }, (_, i) => variant(100 + i, 1500 + 100 * i, "template")), ...variants.filter((v) => v.product_type !== "template").slice(0, 8)];
  const a = pickLive(pool, twins, buyer_types);
  const b = pickLive(pool, twins, buyer_types);
  expect(a.map((v) => v.id)).toEqual(b.map((v) => v.id));
  expect(a).toHaveLength(5);
  expect(new Set(a.map((v) => v.id)).size).toBe(5);
  const counts = new Map<string, number>();
  for (const v of a) counts.set(v.product_type, (counts.get(v.product_type) ?? 0) + 1);
  expect(Math.max(...counts.values())).toBeLessThanOrEqual(2);
  const scored = await worldLane.score(pool, twins, buyer_types);
  const byRevenue = [...scored].sort((x, y) => y.price_cents * y.sim!.p_buy - x.price_cents * x.sim!.p_buy);
  expect(a[0].id).toBe(byRevenue[0].id);
  expect(byRevenue.slice(0, 5).filter((v) => v.product_type === "template").length).toBeGreaterThan(2); // the cap binds
});

test("conformalBand: null below 4 residuals, covers the point, narrower at larger alpha", () => {
  const calib = [0.05, 0.1, 0.2, 0.08, 0.12, 0.3].map((p, i) => ({ p_hat: p, k: [3, 12, 15, 9, 10, 40][i], n: 100 }));
  expect(conformalBand(calib.slice(0, 3), 0.1)).toBeNull();
  const band = conformalBand(calib, 0.1)!;
  expect(band.lo).toBeLessThan(0.1);
  expect(band.hi).toBeGreaterThan(0.1);
  expect(conformalBand(calib, 0.1, 0.4)!.radius).toBeLessThanOrEqual(band.radius);
});

test("real-shopper scale: an average product lands on the real base rate, better ones above, never near agent rates", () => {
  expect(realRate(13, 20, 0.65)).toBeCloseTo(REAL.conversion, 3);
  expect(realRate(18, 20, 0.65)).toBeGreaterThan(REAL.conversion);
  expect(realRate(2, 20, 0.65)).toBeLessThan(REAL.conversion);
  expect(realRate(20, 20, 0.65)).toBeLessThan(0.3);
  expect(realRate(0, 0, 0.65)).toBeCloseTo(REAL.conversion, 3);
});

test("liveCount: an unsure model fills every slot, a confident one launches few, never fewer than 2", () => {
  expect(liveCount([0.2, 0.2, 0.2, 0.2, 0.2], 5)).toBe(5);
  expect(liveCount([0.92, 0.05, 0.03], 5)).toBe(2);
  expect(liveCount([0.6, 0.25, 0.1, 0.05], 5)).toBe(3);
  expect(liveCount([0.99, 0.01], 1)).toBe(1);
});

const report = (tree_id: string, generation: number, rows: [string, number, number, number][]): GenerationReport => ({
  tree_id,
  generation,
  rows: rows.map(([variant_id, predicted_p_buy, real_views, real_sales]) => ({ variant_id, predicted_p_buy, real_views, real_sales, real_rate: real_views ? real_sales / real_views : null })),
  error: 0,
  twins_alive: N_TWINS,
  killed: [],
  cloned: [],
});

test("calibration: running totals over visits keep the sign; a twin that is behind shows behind", () => {
  expect(calibration([])).toMatchObject({ points: [], views: 0, predicted: 0, actual: 0, gap_se: null });
  // Given out of order on purpose. v-carried stays on the shelf: generation 1 reports its running totals (2 -> 12 views).
  const c = calibration([
    report("t", 1, [["v-carried", 0.1, 12, 4], ["v-b", 0.1, 20, 7], ["v-unseen", 0.5, 0, 0]]),
    report("t", 0, [["v-a", 0.1, 20, 6], ["v-carried", 0.1, 2, 1]]),
  ]);
  expect(c.points.map((p) => [p.generation, p.views, p.actual])).toEqual([[0, 22, 7], [1, 52, 17]]);
  expect(c.points[0].predicted).toBeCloseTo(2.2, 9);
  expect(c.views).toBe(52); // not 54: the carried variant's first 2 visits are counted once
  expect(c.predicted).toBeCloseTo(5.2, 9);
  expect(c.actual).toBe(17);
  expect(c.se).toBeCloseTo(Math.sqrt(52 * 0.1 * 0.9), 9);
  expect(c.gap_se).toBeCloseTo((17 - 5.2) / Math.sqrt(52 * 0.1 * 0.9), 9);
  expect(gapText(c)).toBe("twin under-predicts by 11.8 sales (5.5 standard errors)");
  // Over-prediction has the opposite sign; a small gap reads as noise.
  expect(calibration([report("t", 0, [["v", 0.6, 50, 10]])]).gap_se!).toBeLessThan(-2);
  expect(gapText(calibration([report("t", 0, [["v", 0.6, 50, 10]])]))).toContain("over-predicts by 20.0 sales");
  expect(gapText(calibration([report("t", 0, [["v", 0.3, 50, 16]])]))).toContain("within noise");
});

test("hierarchical start: a new tree starts at the level earlier trees learned; no data = the fixed prior, unchanged", async () => {
  const cloud = (tree_id: string, interest_rate: number, wtp_scale: number, n = 4): Twin[] =>
    Array.from({ length: n }, (_, i) => ({ id: `${tree_id}-tw-${i}`, tree_id, weight: 1 / n, alive: true, params: { interest_rate, wtp_scale, price_elasticity: 9, fit: 9 }, born_generation: 0, died_generation: null }));
  const twinsAll = [...cloud("t1", 0.5, 2), ...cloud("t2", 0.2, 1, 40), ...cloud("t-nodata", 0.9, 5), ...cloud("t-new", 0.9, 5)];
  const reports = [report("t1", 0, [["a", 0.1, 20, 8]]), report("t2", 0, [["b", 0.1, 20, 4]]), report("t-nodata", 0, [["c", 0.1, 0, 0]]), report("t-new", 0, [["d", 0.1, 20, 18]])];

  expect(pooledLevel({ twins: twinsAll, reports: [] })).toBeNull();
  expect(pooledLevel({ twins: twinsAll, reports: [report("t-nodata", 0, [["c", 0.1, 0, 0]])] })).toBeNull();
  // Each tree counts once (t2 has 10x the twins of t1); trees without visits and the tree itself are left out.
  const level = pooledLevel({ twins: twinsAll, reports }, "t-new")!;
  expect(level.trees).toBe(2);
  expect(level.interest_logit).toBeCloseTo((Math.log(0.5 / 0.5) + Math.log(0.2 / 0.8)) / 2, 9);
  expect(level.wtp_log).toBeCloseTo(Math.log(2) / 2, 9);

  const median = (tw: Twin[], k: string) => tw.map((t) => t.params[k]).sort((a, b) => a - b)[tw.length >> 1];
  const fixed = sampleTwins(need()), started = sampleTwins(need(), level);
  expect(JSON.stringify(fixed)).toBe(JSON.stringify((await worldLane.build(need())).twins)); // mock build = fixed prior
  started.forEach((t) => TwinSchema.parse(t));
  expect(started.every((t) => t.params.interest_rate > 0 && t.params.interest_rate <= 0.95)).toBe(true);
  expect(median(fixed, "interest_rate")).toBeLessThan(0.15);
  expect(median(started, "interest_rate")).toBeGreaterThan(0.25); // pooled centre = 1/3
  expect(median(started, "interest_rate")).toBeLessThan(0.42);
  expect(median(started, "wtp_scale")).toBeGreaterThan(1.25); // pooled centre = sqrt(2)
  // Still wide: one in ten twins sits far from the centre on either side.
  const ir = started.map((t) => t.params.interest_rate).sort((a, b) => a - b);
  expect(ir[20]).toBeLessThan(0.12);
  expect(ir[180]).toBeGreaterThan(0.6);
  // Tree-specific parameters are not copied (the earlier clouds had price_elasticity 9 and fit 9).
  expect(median(started, "price_elasticity")).toBeGreaterThan(1.3);
  expect(median(started, "price_elasticity")).toBeLessThan(1.7);
  expect(median(started, "fit")).toBeLessThan(2);

  // The point of it: for a market at the earlier trees' level, the first prediction is closer than the fixed prior's.
  const { buyer_types } = await worldLane.build(need());
  const truth = { ...Object.fromEntries(Object.keys(fixed[0].params).map((k) => [k, 1])), interest_rate: 1 / 3, wtp_scale: Math.SQRT2, price_elasticity: 1.5, fit: 1.5 };
  const miss = async (tw: Twin[]) =>
    (await worldLane.score(variants, tw, buyer_types)).reduce((a, v) => a + Math.abs(v.sim!.p_buy - predict(truth, v, buyer_types)), 0) / variants.length;
  expect(await miss(started)).toBeLessThan(0.5 * (await miss(fixed)));
});

test("offer budgets: template buyer types are centred on the typed price; digital ideas are unchanged", async () => {
  const digital = await worldLane.build(need());
  expect(budgetsForOffer(digital.buyer_types, need())).toBe(digital.buyer_types); // a Notion template: untouched
  const phone: Need = { ...need("need-phone"), text: "iPhone for 200$" };
  const base = await worldLane.build({ ...phone, text: "a phone" }); // same id = same template draw, no typed price
  const offer = await worldLane.build(phone);
  const centre = (bts: typeof offer.buyer_types) => Math.exp(bts.reduce((a, b) => a + b.share * Math.log(b.wtp_median_cents), 0));
  expect(centre(offer.buyer_types) / 20000).toBeGreaterThan(0.99);
  expect(centre(offer.buyer_types) / 20000).toBeLessThan(1.01);
  // Ratios between buyer types, shares and spreads are kept.
  offer.buyer_types.forEach((b, i) => {
    expect(b.share).toBe(base.buyer_types[i].share);
    expect(b.wtp_spread).toBe(base.buyer_types[i].wtp_spread);
    expect(b.wtp_median_cents / offer.buyer_types[0].wtp_median_cents).toBeCloseTo(base.buyer_types[i].wtp_median_cents / base.buyer_types[0].wtp_median_cents, 2);
  });
  // The point: a EUR 200 phone is no longer priced out for everyone.
  const v = { ...variant(0, 20000, "other"), title: "iPhone 11 64GB, refurbished", pitch: "Unlocked, tested battery.", audience: "budget buyers" };
  const before = (await worldLane.score([v], base.twins, base.buyer_types))[0].sim!.p_buy;
  const after = (await worldLane.score([v], offer.twins, offer.buyer_types))[0].sim!.p_buy;
  expect(before).toBeLessThan(0.005);
  expect(after).toBeGreaterThan(0.02);
});

test("blind backtest: the pooled level of our agent buyers never reaches a backtest build", () => {
  const cloud: Twin[] = Array.from({ length: 4 }, (_, i) => ({ id: `t1-tw-${i}`, tree_id: "t1", weight: 0.25, alive: true, params: { interest_rate: 0.5, wtp_scale: 2 }, born_generation: 0, died_generation: null }));
  const state = () => ({ twins: cloud, reports: [report("t1", 0, [["a", 0.1, 20, 8]])] });
  expect(startLevel(need(), true, state)).not.toBeNull(); // a planted tree in live mode starts at the pooled level
  const blind = { ...need("need-bt"), tree_id: BLIND_TREE_ID };
  let read = false;
  expect(startLevel(blind, true, () => ((read = true), state()))).toBeNull();
  expect(read).toBe(false); // the stored sales are not even read
  expect(startLevel(need(), false, state)).toBeNull(); // mock mode: fixed prior
  expect(JSON.stringify(sampleTwins(blind, startLevel(blind, true, state)))).toBe(JSON.stringify(sampleTwins(blind)));
});

test("visit allocation follows the tested rule: visits in proportion to sharpened Thompson wins on price x buy rate", async () => {
  const { buyer_types, twins } = await worldLane.build(need());
  const live = [variant(0, 900), variant(1, 900), variant(2, 900), variant(3, 900)];
  const views = (id: string, n: number) => ({ variant_id: id, source: "agent" as const, views: n });
  const sales = (id: string, n: number) => Array.from({ length: n }, (_, i) => ({ id: `${id}-s${i}`, variant_id: id, tree_id: "tree-x", amount_cents: 900, currency: "EUR", buyer_kind: "agent", created_at: "2026-12-03T10:00:00Z" }) as unknown as Sale);
  // No data, same price and page: about even.
  const even = allocateVisits(live, twins, buyer_types, [], [], 16);
  expect([...even.values()].reduce((a, b) => a + b, 0)).toBe(16);
  expect(Math.min(...even.values())).toBeGreaterThanOrEqual(2);
  // v-0 sold 9 of 12, the others 1 of 12: v-0 gets most of the visits, every live variant keeps at least one.
  const ex = live.map((v) => views(v.id, 12));
  const sl = [...sales("v-0", 9), ...sales("v-1", 1), ...sales("v-2", 1), ...sales("v-3", 1)];
  const a = allocateVisits(live, twins, buyer_types, sl, ex, 16);
  expect([...a.values()].reduce((x, y) => x + y, 0)).toBe(16);
  expect(a.get("v-0")).toBe(13);
  expect([a.get("v-1"), a.get("v-2"), a.get("v-3")]).toEqual([1, 1, 1]);
  expect(JSON.stringify([...allocateVisits(live, twins, buyer_types, sl, ex, 16)])).toBe(JSON.stringify([...a])); // deterministic
  expect([...allocateVisits(live, twins, buyer_types, sl, ex, 16, 0).values()].reduce((x, y) => x + y, 0)).toBe(16); // no floor = the tested rule
});
