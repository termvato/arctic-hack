import { expect, test } from "vitest";
import { auroc, bootstrap, pearson, permutationP, ranks, scoreMethod, spearman } from "./score";

test("ranks average ties", () => {
  expect(ranks([10, 20, 20, 5])).toEqual([2, 3.5, 3.5, 1]);
  expect(ranks([0, 0, 0])).toEqual([2, 2, 2]);
});

test("spearman: monotone = 1, reversed = -1, constant = NaN", () => {
  expect(spearman([1, 2, 3, 4], [10, 100, 1000, 10000])).toBeCloseTo(1, 12);
  expect(spearman([1, 2, 3, 4], [4, 3, 2, 1])).toBeCloseTo(-1, 12);
  expect(spearman([1, 2, 3], [5, 5, 5])).toBeNaN();
});

test("spearman matches the textbook value without ties", () => {
  // x ranks 1..5, y ranks [2,1,4,3,5]: d^2 = 1+1+1+1+0 = 4 -> rho = 1 - 6*4/(5*24) = 0.8
  expect(spearman([1, 2, 3, 4, 5], [20, 10, 40, 30, 50])).toBeCloseTo(0.8, 12);
});

test("spearman with ties equals pearson on average ranks", () => {
  const x = [3, 1, 4, 1, 5, 9, 2, 6], y = [0, 0, 10, 2, 0, 50, 1, 9];
  expect(spearman(x, y)).toBeCloseTo(pearson(ranks(x), ranks(y)), 12);
  expect(Math.abs(spearman(x, y))).toBeLessThanOrEqual(1);
});

test("auroc: perfect, inverted, ties and one-class", () => {
  expect(auroc([0.9, 0.8, 0.1, 0.2], [true, true, false, false])).toBe(1);
  expect(auroc([0.1, 0.2, 0.9, 0.8], [true, true, false, false])).toBe(0);
  expect(auroc([0.5, 0.5], [true, false])).toBe(0.5);
  // pos {3,1}, neg {2}: pairs (3>2)=1, (1<2)=0 -> 0.5
  expect(auroc([3, 1, 2], [true, true, false])).toBe(0.5);
  expect(auroc([1, 2], [true, true])).toBeNaN();
});

test("bootstrap: deterministic, contains the estimate on clean data, skips NaN resamples", () => {
  const x = Array.from({ length: 19 }, (_, i) => i), y = x.map((v) => v * 2 + (v % 3));
  const stat = (idx: number[]) => spearman(idx.map((i) => x[i]), idx.map((i) => y[i]));
  const a = bootstrap(19, stat, { seed: "t" }), b = bootstrap(19, stat, { seed: "t" });
  expect(a).toEqual(b);
  expect(a.lo).toBeLessThanOrEqual(a.est);
  expect(a.hi).toBeGreaterThanOrEqual(a.lo);
  expect(a.hi).toBeLessThanOrEqual(1);
  expect(a.lo).toBeGreaterThan(0.8);
  // two items: many resamples repeat one item, so spearman is NaN there and those are skipped
  const c = bootstrap(2, (idx) => spearman(idx, idx.map((i) => i * 3)), { B: 200 });
  expect(c.n_boot).toBeLessThan(200);
  expect(c.n_boot).toBeGreaterThan(0);
});

test("permutation p is small for a strong signal and large for none", () => {
  const x = Array.from({ length: 19 }, (_, i) => i);
  expect(permutationP(x, x.map((v) => v * v), 2000)).toBeLessThan(0.01);
  expect(permutationP(x, x.map((v) => -v), 2000)).toBeGreaterThan(0.9);
});

test("scoreMethod leaves middling out of AUROC", () => {
  const rows = [
    { score: 0.9, outcome: 1000, label: "strong" as const },
    { score: 0.1, outcome: 500, label: "middling" as const },
    { score: 0.2, outcome: 0, label: "weak" as const },
  ];
  const s = scoreMethod(rows, "x");
  expect(s.auroc.est).toBe(1);
  expect(s.spearman.est).toBeCloseTo(0.5, 12);
  expect(s.n_strong).toBe(1);
  expect(s.n_weak).toBe(1);
});
