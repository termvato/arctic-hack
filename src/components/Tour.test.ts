import { describe, expect, it } from "vitest";
import type { FlowData } from "./Flow";
import { META, RACE } from "./raceData";
import { autoNext, cardWidth, counter, liveRunner, placeCard, RUN_LAST, RUN_SECONDS, runStart, scrollDelta, secondsOf, STEPS, stepStatus, TOUR_EXAMPLE_IDEA, tourKey, type Rect } from "./Tour";

const idle: FlowData = {
  idea: null, planting: false, simBusy: false, buyersRunning: false, inFlight: 0, genBusy: false, auto: null, done: false,
  autoRule: { sure: 0.9, maxRounds: 4 }, generation: null, versions: 0, twinsAlive: 0, twinsDropped: 0, live: 0,
  round: { visits: 0, buys: 0 }, shopped: false, report: null, sim: null, winner: null,
};
const running: FlowData = {
  ...idle, idea: "a checklist for drone pilots", generation: 1, versions: 24, twinsAlive: 180, twinsDropped: 20, live: 4,
  round: { visits: 16, buys: 5 }, shopped: true, report: { generation: 0, predicted: 4.2, actual: 5, killed: 2, bred: 4 },
  winner: { title: "Drone checklist", price_cents: 900, sure: 0.8 },
};
const byId = (id: string) => STEPS.find((s) => s.id === id)!;

describe("tour steps", () => {
  it("are six stops and an end card in pitch order, then the extra stops", () => {
    expect(STEPS.map((s) => s.id)).toEqual(["open", "predict", "human", "improve", "correct", "outcome", "close", "proof", "challenge"]);
    expect(STEPS.map((s) => s.chapter ?? "-").join(" ")).toBe("- PREDICT PREDICT IMPROVE CORRECT - - - -");
    expect(STEPS.filter((s) => s.extra).map((s) => s.id)).toEqual(["proof", "challenge"]);
    expect(RUN_LAST).toBe(6);
  });

  it("take one minute in the auto run: 6 s to open, 10 s per stop", () => {
    expect(RUN_SECONDS).toBe(60);
    expect(secondsOf(byId("open"))).toBe(6);
    expect(STEPS.slice(1, 6).every((s) => secondsOf(s) === 10)).toBe(true);
    expect(runStart(1)).toBe(6);
    expect(runStart(RUN_LAST)).toBe(56);
  });

  it("keep captions to 8 words, the technical line short, and the agreed wording", () => {
    for (const s of STEPS) {
      expect(s.headline.split(/\s+/).length, s.id).toBeLessThanOrEqual(8);
      expect((s.tech ?? "").split(/\s+/).length, s.id).toBeLessThanOrEqual(11);
      const text = `${s.headline} ${s.tech ?? ""} ${s.waiting ?? ""}`.toLowerCase();
      for (const bad of ["real sales", "real visits", "2.2x"]) expect(text, s.id).not.toContain(bad);
    }
    expect(byId("open").headline).toBe("No founder should launch on gut.");
    expect(byId("predict").tech).toBe("200 candidate demand curves: a particle filter over buyers");
    expect(byId("human").tech).toBe("Web research and synthetic humans set the prior");
    expect(byId("improve").tech).toBe("24 versions per generation; Thompson sampling picks who gets traffic");
    expect(byId("correct").tech).toBe("Every checkout reweights the curves");
    expect(byId("outcome").headline).toBe("Predicted launch outcome");
    expect(byId("outcome").target).toBe('[data-tour="launch"]');
    expect(byId("close").headline).toBe("Predict. Improve. Correct.");
  });

  it("open and close with a full-screen card and point at a target in between", () => {
    expect(STEPS[0].target).toBeNull();
    expect(STEPS[RUN_LAST].target).toBeNull();
    expect(STEPS.filter((_, k) => k !== 0 && k !== RUN_LAST).every((s) => s.target)).toBe(true);
  });

  it("quote the proof from raceData", () => {
    const usd = (v: number) => `$${Math.round(v).toLocaleString("en-US")}`;
    const h = byId("proof").headline;
    expect(h).toBe(`${usd(RACE.thompson_pooled_sharp.at(-1)!)} against ${usd(RACE.ab.at(-1)!)} from the same ${META.visits.toLocaleString("en-US")} visits`);
    expect(h).toContain("$1,222 against $1,026");
  });

  it("wait for state that has not happened yet, and light up once it has", () => {
    expect(stepStatus(byId("open"), idle)).toBe("static");
    for (const id of ["predict", "improve", "correct", "outcome"]) {
      expect(stepStatus(byId(id), idle), id).toBe("waiting");
      expect(stepStatus(byId(id), running), id).toBe("ready");
      expect(byId(id).waiting, id).toBeTruthy();
    }
    expect(stepStatus(byId("correct"), { ...running, round: { visits: 16, buys: 0 } })).toBe("waiting");
    expect(byId("correct").waiting).toBe("waiting for the first test-mode orders…");
    expect(stepStatus(byId("predict"), { ...running, planting: true })).toBe("waiting");
  });
});

describe("tour counter and pace", () => {
  it("counts only the auto-run stops; the end card has no count, the extra stops just their number", () => {
    expect(counter(0)).toBe("1 of 6");
    expect(counter(5)).toBe("6 of 6");
    expect(counter(RUN_LAST)).toBeNull();
    expect(counter(7)).toBe("8");
    expect(counter(8)).toBe("9");
  });

  it("moves on after 10 s, but holds the CORRECT stop up to 8 s more for the first orders", () => {
    const improve = byId("improve"), correct = byId("correct");
    expect(autoNext(improve, 9_900, false)).toBe(false);
    expect(autoNext(improve, 10_000, false)).toBe(true);
    expect(autoNext(correct, 10_000, true)).toBe(true);
    expect(autoNext(correct, 10_000, false)).toBe(false);
    expect(autoNext(correct, 14_000, true)).toBe(true);
    expect(autoNext(correct, 17_900, false)).toBe(false);
    expect(autoNext(correct, 18_000, false)).toBe(true);
    expect(RUN_SECONDS + correct.hold!).toBeLessThanOrEqual(70);
  });
});

describe("live run", () => {
  const setup = (planted?: string) => {
    const runs: string[] = [], plants: string[] = [];
    let resolve: (id: string | undefined) => void = () => {};
    const r = liveRunner((id) => runs.push(id), (text) => { plants.push(text); return new Promise((res) => { resolve = res; }); });
    return { r, runs, plants, land: async () => { resolve(planted); await Promise.resolve(); await Promise.resolve(); } };
  };

  it("starts autopilot on the selected idea, once per tour start", () => {
    const { r, runs, plants } = setup();
    expect(r.start("t1", false)).toBe("autopilot");
    r.update("t1", false);
    expect(runs).toEqual(["t1"]);
    expect(plants).toEqual([]);
  });

  it("does not start a second run while autopilot is running", () => {
    const { r, runs } = setup();
    expect(r.start("t1", true)).toBe("running");
    expect(runs).toEqual([]);
  });

  it("with no idea, plants the example and starts autopilot once the dashboard shows it", async () => {
    const { r, runs, plants, land } = setup("t9");
    expect(r.start(undefined, false)).toBe("plant");
    expect(r.start(undefined, false)).toBe("plant");
    expect(plants).toEqual([TOUR_EXAMPLE_IDEA]);
    await land();
    r.update(undefined, true);
    r.update("t9", true);
    expect(runs).toEqual([]);
    r.update("t9", false);
    r.update("t9", false);
    expect(runs).toEqual(["t9"]);
  });

  it("gives up quietly if the plant fails", async () => {
    const { r, runs, land } = setup(undefined);
    r.start(undefined, false);
    await land();
    r.update("t1", false);
    expect(runs).toEqual([]);
  });
});

describe("tour keys", () => {
  const n = STEPS.length;
  it("step forward and back, clamped at both ends", () => {
    expect(tourKey("ArrowRight", 0, n)).toBe(1);
    expect(tourKey(" ", 3, n)).toBe(4);
    expect(tourKey("PageDown", n - 1, n)).toBe(n - 1);
    expect(tourKey("ArrowLeft", 0, n)).toBe(0);
    expect(tourKey("PageUp", 5, n)).toBe(4);
  });
  it("jump with number keys (the extra stops are 8 and 9), Home and End", () => {
    expect(tourKey("1", 6, n)).toBe(0);
    expect(STEPS[tourKey("8", 0, n) as number].id).toBe("proof");
    expect(STEPS[tourKey("9", 0, n) as number].id).toBe("challenge");
    expect(tourKey("0", 0, n)).toBeNull();
    expect(tourKey("0", 0, 12)).toBe(9);
    expect(tourKey("End", 0, n)).toBe(n - 1);
    expect(tourKey("Home", 7, n)).toBe(0);
  });
  it("exit, toggle auto, and ignore everything else", () => {
    expect(tourKey("Escape", 4, n)).toBe("exit");
    expect(tourKey("a", 4, n)).toBe("auto");
    expect(tourKey("x", 4, n)).toBeNull();
    expect(tourKey("Enter", 4, n)).toBeNull();
  });
});

describe("caption card placement", () => {
  const view = { w: 1440, h: 900 }, card = { w: 460, h: 300 };
  const overlaps = (a: Rect, b: Rect) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  const inView = (p: { x: number; y: number }, c = card, v = view) => p.x >= 0 && p.y >= 0 && p.x + c.w <= v.w && p.y + c.h <= v.h;
  const sizes = [view, { w: 1720, h: 1000 }, { w: 2000, h: 1100 }];

  it("centres a full-screen card", () => {
    expect(placeCard([], card, view)).toEqual({ x: 490, y: 300, side: "center" });
  });

  it("never covers the target when any side has room, at every projector size", () => {
    for (const v of sizes) {
      const c = { w: Math.min(640, Math.max(440, v.w * 0.32)), h: 300 };
      const targets: Rect[] = [
        { x: 300, y: 10, w: 900, h: 60 }, // the idea box in the header
        { x: 30, y: 180, w: 470, h: 330 }, // a left tile
        { x: v.w - 500, y: 180, w: 470, h: 330 }, // a right tile
        { x: 30, y: 520, w: 940, h: 360 }, // a wide tile at the bottom
        { x: 200, y: 330, w: 1040, h: 420 }, // a chart in a sheet
      ];
      for (const t of targets) {
        const p = placeCard([t], c, v);
        expect(overlaps({ x: p.x, y: p.y, ...c }, t), JSON.stringify([v, t])).toBe(false);
        expect(inView(p, c, v)).toBe(true);
      }
    }
  });

  it("sits beside the whole lit area when two things are lit", () => {
    const a = { x: 500, y: 180, w: 450, h: 330 }, b = { x: 960, y: 520, w: 450, h: 360 };
    const p = placeCard([a, b], card, view);
    expect(overlaps({ x: p.x, y: p.y, ...card }, a) || overlaps({ x: p.x, y: p.y, ...card }, b)).toBe(false);
  });

  it("sits between two lit things when no side of both has room, at every projector size", () => {
    for (const v of sizes) {
      const s = v.w / 1440;
      const lit: Rect[][] = [
        [{ x: 30 * s, y: 90, w: 570 * s, h: 330 }, { x: 600 * s, y: 480, w: 800 * s, h: 400 }], // predicted vs actual + agent buyers
        [{ x: 175 * s, y: 6, w: 596 * s, h: 74 }, { x: 618 * s, y: 168, w: 777 * s, h: 500 }], // idea box + market twin
      ];
      for (const holes of lit) {
        const w = cardWidth(holes, v), c = { w, h: w > 640 ? 180 : 300 };
        const p = placeCard(holes, c, v);
        for (const h of holes) expect(overlaps({ x: p.x, y: p.y, ...c }, h), JSON.stringify([v, h])).toBe(false);
        expect(inView(p, c, v)).toBe(true);
      }
    }
  });

  it("honours a preferred side when it fits, and stays on screen when nothing fits", () => {
    expect(placeCard([{ x: 200, y: 420, w: 1040, h: 300 }], card, view, "above").side).toBe("above");
    const p = placeCard([{ x: 0, y: 0, w: 1440, h: 900 }], card, view);
    expect(inView(p)).toBe(true);
  });
});

describe("card width and scrolling", () => {
  const view = { w: 1440, h: 900 };
  it("uses a narrow card beside small targets and a wide one over or under full-width targets", () => {
    expect(cardWidth([{ x: 30, y: 180, w: 470, h: 330 }], view)).toBe(460.8);
    expect(cardWidth([{ x: 40, y: 220, w: 1360, h: 430 }], view)).toBe(1040);
    expect(cardWidth([{ x: 30, y: 60, w: 910, h: 760 }], view)).toBe(452);
    expect(cardWidth([{ x: 30, y: 90, w: 570, h: 330 }, { x: 600, y: 480, w: 800, h: 400 }], view)).toBe(460.8);
    expect(cardWidth([], view)).toBe(1100);
  });
  it("scrolls only when needed, centring what fits and top-aligning what does not", () => {
    expect(scrollDelta({ x: 0, y: 200, w: 100, h: 300 }, view)).toBe(0);
    expect(scrollDelta({ x: 0, y: 1200, w: 100, h: 300 }, view)).toBe(870);
    expect(scrollDelta({ x: 0, y: 300, w: 100, h: 1000 }, view)).toBe(220);
    expect(scrollDelta({ x: 0, y: 230, w: 100, h: 420 }, view, "below")).toBe(150);
    expect(scrollDelta({ x: 0, y: 300, w: 100, h: 380 }, view, "above")).toBe(-200);
  });
});
