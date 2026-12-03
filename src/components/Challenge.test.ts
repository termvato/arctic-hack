import { describe, expect, it } from "vitest";
import { logBB as worldLogBB, rng as worldRng, samplePrior as worldSamplePrior } from "@/world";
import { SAME_ITEM } from "./sameItem";
import { allocate, bestInHindsight, buildTwin, converged, logBB, N_CURVES, perVisit, playAll, playRound, reweight, rng, ROUND_SIZE, ROUNDS, samplePrior, startRun } from "./challengeLoop";

const levels = SAME_ITEM.items.find((it) => it.id === "1005157")!.levels;

describe("challenge loop: browser copies match the world model", () => {
  it("rng, samplePrior and logBB equal src/world", () => {
    const a = rng(42), b = worldRng(42);
    for (let i = 0; i < 50; i++) expect(a()).toBe(b());
    const ra = rng(9), rb = worldRng(9);
    const level = { interest_logit: -3, wtp_log: 0.1, trees: 1 };
    for (let i = 0; i < 50; i++) expect(samplePrior(ra, i % 10 === 9 ? 2 : 1, level)).toEqual(worldSamplePrior(rb, i % 10 === 9 ? 2 : 1, level));
    for (const [k, n, p] of [[0, 100, 0.02], [3, 100, 0.02], [7, 40, 0.3], [0, 1, 0.5]]) expect(logBB(k, n, p)).toBeCloseTo(worldLogBB(k, n, p, 30), 10);
  });
});

describe("challenge loop", () => {
  it("allocation always sums to the round size", () => {
    const r = rng(3);
    for (let t = 0; t < 500; t++) {
      const q = Array.from({ length: 5 }, () => (r() < 0.3 ? 0 : r()));
      const n = allocate(q);
      expect(n.reduce((a, b) => a + b, 0)).toBe(ROUND_SIZE);
      q.forEach((x, i) => { if (x === 0 && q.some((y) => y > 0)) expect(n[i]).toBe(0); });
    }
    expect(allocate([0, 0, 0, 0, 0]).reduce((a, b) => a + b, 0)).toBe(ROUND_SIZE);
    let run = startRun(levels, 1, 5);
    for (let i = 0; i < ROUNDS; i++) { run = playRound(run); expect(run.rounds[i].visits.reduce((a, b) => a + b, 0)).toBe(ROUND_SIZE); expect(run.rounds[i].visitors.length).toBe(ROUND_SIZE); }
  });

  it("reweighting is a proper Bayes normalisation", () => {
    const twin = buildTwin(levels, 11);
    const w0 = Array.from({ length: N_CURVES }, (_, c) => (c + 1) / ((N_CURVES * (N_CURVES + 1)) / 2));
    const n = [40, 0, 30, 20, 10], k = [2, 0, 1, 0, 1];
    const w = reweight(twin, w0, n, k);
    expect(w.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 12);
    expect(w.every((x) => x >= 0)).toBe(true);
    const lik = (c: number) => Math.exp(n.reduce((a, ni, i) => (ni ? a + logBB(k[i], ni, twin.at[c][i]) : a), 0));
    for (const [a, b] of [[0, 1], [5, 120], [33, 199]]) expect(w[a] / w[b]).toBeCloseTo((w0[a] * lik(a)) / (w0[b] * lik(b)), 8);
    expect(reweight(twin, w0, [0, 0, 0, 0, 0], [0, 0, 0, 0, 0]).map((x, i) => x - w0[i]).every((d) => Math.abs(d) < 1e-12)).toBe(true);
  });

  it("a run is reproducible given a seed and differs across seeds", () => {
    const a = playAll(startRun(levels, 2, 7)), b = playAll(startRun(levels, 2, 7)), c = playAll(startRun(levels, 2, 8));
    expect(a).toEqual(b);
    expect(a.rounds.map((x) => x.visits)).not.toEqual(c.rounds.map((x) => x.visits));
    expect(a.rounds.length).toBe(ROUNDS);
    expect(playRound(a)).toBe(a);
    const end = a.snaps[ROUNDS];
    expect(end.n.reduce((x, y) => x + y, 0)).toBe(ROUNDS * ROUND_SIZE);
    expect(end.dropped.filter((d) => d === 0).length).toBeGreaterThanOrEqual(1);
    expect(end.dropped[converged(a)]).toBe(0);
  });

  it("best price in hindsight earns at least every fixed price in expectation", () => {
    for (const it of SAME_ITEM.items) {
      const best = bestInHindsight(it.levels);
      for (const l of it.levels) expect(perVisit(it.levels[best])).toBeGreaterThanOrEqual(perVisit(l));
      const runs = 30;
      for (let pick = 0; pick < it.levels.length; pick++) {
        let you = 0, hind = 0;
        for (let s = 1; s <= runs; s++) { const r = playAll(startRun(it.levels, pick, s * 101 + pick)); you += r.snaps[ROUNDS].you / runs; hind += r.snaps[ROUNDS].best / runs; }
        expect(hind).toBeGreaterThanOrEqual(you);
      }
    }
  }, 120_000);
});
