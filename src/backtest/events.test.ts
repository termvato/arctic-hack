import { expect, test } from "vitest";
import { BacktestEvent, EVENTS, asOf, unverifiedCount } from "./events";
import fixture from "./fixture.json";
import { computeMockBacktest } from "./mock";
import { BacktestResult, evidenceText, leakCount, makeVariant, type RawEvidence } from "./pipeline";

test("19 events, 7 strong / 6 middling / 6 weak, unique ids, numbered 1..19", () => {
  expect(EVENTS).toHaveLength(19);
  const count = (l: string) => EVENTS.filter((e) => e.label === l).length;
  expect([count("strong"), count("middling"), count("weak")]).toEqual([7, 6, 6]);
  expect(new Set(EVENTS.map((e) => e.id)).size).toBe(19);
  expect(EVENTS.map((e) => e.n)).toEqual(Array.from({ length: 19 }, (_, i) => i + 1));
});

test("launch dates fall in 1 Jul - 15 Nov 2026 and as_of is the day before, 00:00 UTC", () => {
  for (const e of EVENTS) {
    expect(e.launch_date >= "2026-07-01" && e.launch_date <= "2026-11-15").toBe(true);
    expect(Date.parse(e.launch_date + "T00:00:00Z") - Date.parse(asOf(e))).toBe(86_400_000);
  }
  expect(asOf({ launch_date: "2026-08-01" })).toBe("2026-07-31T00:00:00Z");
  expect(asOf({ launch_date: "2026-03-01" })).toBe("2026-02-28T00:00:00Z");
});

test("unverified flags are kept", () => {
  const byId = Object.fromEntries(EVENTS.map((e) => [e.id, e]));
  expect(byId.outbid.price_text).toContain("unverified");
  expect(byId.ritmo.price_text).toContain("launch-day prices unverified");
  expect(byId.edgebar.price_text).toContain("(unverified)");
  expect(byId.licitacerta.launch_date_text).toContain("unverified");
  expect(EVENTS.reduce((a, e) => a + unverifiedCount(e), 0)).toBeGreaterThanOrEqual(15);
});

test("outcome numbers agree with the labels at the extremes", () => {
  for (const e of EVENTS) {
    if (e.label === "weak") expect(e.outcome_usd).toBeLessThanOrEqual(50);
    if (e.label === "strong" && e.id !== "plugthis") expect(e.outcome_usd).toBeGreaterThanOrEqual(1000);
  }
});

test("the schema rejects a bad event", () => {
  expect(BacktestEvent.safeParse({ ...EVENTS[0], label: "great" }).success).toBe(false);
  expect(BacktestEvent.safeParse({ ...EVENTS[0], launch_date: "19 Aug 2026" }).success).toBe(false);
  expect(BacktestEvent.safeParse({ ...EVENTS[0], url: "outbid" }).success).toBe(false);
});

test("the launched product becomes a valid variant at its launch price", () => {
  const v = makeVariant(EVENTS[2]);
  expect(v.price_cents).toBe(1900);
  expect(v.title).toBe("MailCheap");
});

test("leak count counts pages acquired after as_of", () => {
  const ev: RawEvidence = {
    source: "live-search",
    hits: [
      { url: "a", title: "", query: "q", acquired_at: "2026-07-30T00:00:00Z", published_at: null },
      { url: "b", title: "", query: "q", acquired_at: "2026-08-02T00:00:00Z", published_at: null },
      { url: "c", title: "", query: "q", acquired_at: null, published_at: "2026-09-01T00:00:00Z" },
      { url: "d", title: "", query: "q", acquired_at: null, published_at: null },
    ],
    own_page: { url: "x", status: "ok", acquired_at: "2026-08-05T00:00:00Z" },
  };
  expect(leakCount(ev, "2026-07-31T00:00:00Z")).toBe(3);
  expect(evidenceText({ source: "none", hits: [], own_page: null })).toBeNull();
});

test("mock backtest is offline, deterministic and equals the checked-in fixture", async () => {
  const a = BacktestResult.parse(await computeMockBacktest());
  expect(a.mode).toBe("mock");
  expect(a.events).toHaveLength(19);
  expect(a.methods.find((m) => m.id === "world")!.leak_count).toBe(0);
  expect(JSON.parse(JSON.stringify(a))).toEqual(fixture);
});
