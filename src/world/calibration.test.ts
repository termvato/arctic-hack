import { expect, test } from "vitest";
import type { GenerationReport } from "@/contracts";
import { calibration, uniqueReports } from "@/world/calibration";

const rep = (generation: number, rows: [string, number, number, number][], tree_id = "t"): GenerationReport => ({
  tree_id, generation, error: null, twins_alive: 200, killed: [], cloned: [],
  rows: rows.map(([variant_id, predicted_p_buy, real_views, real_sales]) => ({ variant_id, predicted_p_buy, real_views, real_sales })) as GenerationReport["rows"],
});

test("uniqueReports keeps one report per tree and generation, the one with visits", () => {
  const empty = rep(1, [["a", 0.5, 0, 0]]), full = rep(1, [["a", 0.5, 10, 4]]);
  const g0 = rep(0, [["a", 0.5, 0, 0]]), other = rep(1, [["z", 0.2, 3, 1]], "u");
  expect(uniqueReports([g0, empty, full, empty, other])).toEqual([g0, full, other]);
  expect(uniqueReports([full, full, full])).toHaveLength(1);
});

test("calibration counts repeated reports once", () => {
  const g0 = rep(0, [["a", 0.4, 20, 17]]), g2 = rep(2, [["a", 0.4, 20, 17], ["b", 0.5, 28, 18]]);
  const once = calibration([g0, g2]);
  const thrice = calibration([g0, rep(1, [["a", 0.4, 20, 17]]), rep(1, [["a", 0.4, 20, 17]]), g2, g2, g2]);
  expect(thrice.views).toBe(48);
  expect(thrice.actual).toBe(35);
  expect(thrice.predicted).toBeCloseTo(once.predicted, 10);
  expect(thrice.points).toHaveLength(2);
});
