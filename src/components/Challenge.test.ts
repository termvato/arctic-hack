import { describe, expect, it } from "vitest";
import { SAME_ITEM } from "./sameItem";
import { perVisit, race, VISITS } from "./Challenge";

describe("challenge race", () => {
  const levels = SAME_ITEM.items.find((it) => it.id === "1005157")!.levels;

  it("is deterministic for a seed", () => {
    expect(race(levels, 2, 7)).toEqual(race(levels, 2, 7));
    expect(race(levels, 2, 7).prim).not.toEqual(race(levels, 2, 8).prim);
  });

  it("spends the whole visit budget and picks the best recorded revenue per visit", () => {
    const r = race(levels, 0, 1);
    expect(r.primVisits.reduce((a, b) => a + b, 0)).toBe(VISITS);
    expect(r.you.length).toBe(r.best.length);
    for (const l of levels) expect(perVisit(levels[r.bestIdx])).toBeGreaterThanOrEqual(perVisit(l));
  });

  it("best price in hindsight earns at least every fixed price in expectation", () => {
    for (const it of SAME_ITEM.items) {
      const runs = 100;
      for (let pick = 0; pick < it.levels.length; pick++) {
        let you = 0, best = 0;
        for (let s = 1; s <= runs; s++) { const r = race(it.levels, pick, s); you += r.you.at(-1)! / runs; best += r.best.at(-1)! / runs; }
        expect(best).toBeGreaterThanOrEqual(you);
      }
    }
  }, 60_000);
});
