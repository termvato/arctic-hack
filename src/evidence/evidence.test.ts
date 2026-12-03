import { describe, expect, it } from "vitest";
import { REAL } from "@/world/real";
import { applyRatings, toItems, verbatim, FIT } from "./index";
import { ADJ_BOUND, MIN_RELEVANT, aggregate, baseRate, evidenceAdjustment, features, median, priceFactor, verdict, type EvidenceItem, type Fit, type Stance } from "./verdict";

const item = (i: number, snippet: string): EvidenceItem => ({ url: `https://example.com/${i}`, source: "example.com", date: null, title: `t${i}`, snippet, query: "q", lens: "demand" });
const stances = (o: Partial<Record<Stance, number>>) => (Object.entries(o) as [Stance, number][]).flatMap(([s, n]) => Array<Stance>(n).fill(s));

describe("retrieval", () => {
  it("keeps only hits with a URL and a snippet, one per URL, and drops the idea's own site", () => {
    const hits = [
      { title: "a", url: "https://a.com/1", snippet: "people  ask\nfor this" },
      { title: "no snippet", url: "https://a.com/2" },
      { title: "no url", url: "", snippet: "text" },
      { title: "dup", url: "https://a.com/1", snippet: "again" },
      { title: "own", url: "https://www.mine.com/x", snippet: "our page" },
    ];
    const out = toItems([{ lens: "demand", query: "q", hits }], ["mine.com"]);
    expect(out.map((o) => o.url)).toEqual(["https://a.com/1"]);
    expect(out[0].snippet).toBe("people ask for this");
    expect(out[0].source).toBe("a.com");
  });
});

describe("sentiment", () => {
  it("accepts a quote only when the snippet contains it", () => {
    expect(verbatim("I would pay for this", "Honestly, I would  pay for this today.")).toBe("I would pay for this");
    expect(verbatim("I would never pay", "Honestly, I would pay for this today.")).toBeNull();
    expect(verbatim("pay", "I would pay")).toBeNull(); // too short to be evidence
  });

  it("counts a page as irrelevant when the model's quote is not in it, and skipped pages too", () => {
    const items = [item(1, "I am looking for a tool that tracks unpaid invoices"), item(2, "Our app tracks invoices for $12 per month"), item(3, "something else entirely")];
    const { items: rated, competitor } = applyRatings(items, [
      { i: 1, stance: "wants", quote: "a made up sentence that is not there" },
      { i: 2, stance: "served", quote: "Our app tracks invoices", prices: [{ amount: 12, quote: "$12 per month" }, { amount: 99, quote: "$99 per year" }, { amount: 5, quote: "$12 per month" }] },
    ]);
    expect(rated.map((r) => r.stance)).toEqual(["irrelevant", "served", "irrelevant"]);
    expect(rated[1].quote).toBe("Our app tracks invoices");
    expect(competitor).toEqual([{ cents: 1200, url: "https://example.com/2", source: "example.com", quote: "$12 per month" }]); // unverifiable prices dropped
  });

  it("keeps one price per page, the cheapest", () => {
    const { competitor } = applyRatings([item(1, "Plans: Basic $9 per month, Pro $29 per month")], [{ i: 1, stance: "served", quote: "Plans: Basic $9 per month", prices: [{ amount: 29, quote: "Pro $29 per month" }, { amount: 9, quote: "Basic $9 per month" }] }]);
    expect(competitor.map((c) => c.cents)).toEqual([900]);
  });

  it("aggregates shares over relevant pages and says when there is not enough", () => {
    const s = aggregate(stances({ wants: 3, served: 6, complains: 2, hostile: 1, irrelevant: 8 }));
    expect(s).toMatchObject({ n: 20, relevant: 12, enough: true });
    expect(s.shares.wants).toBeCloseTo(0.25);
    expect(s.shares.irrelevant).toBe(0);
    expect(aggregate(stances({ wants: MIN_RELEVANT - 1, irrelevant: 30 })).enough).toBe(false);
    expect(aggregate([]).shares.wants).toBe(0);
  });
});

describe("verdict maths", () => {
  const fit: Fit = { ...FIT, use_evidence: false, cuts: { low: 4, high: 6 }, price_range_cents: [100, 4900] };
  const enough = aggregate(stances({ wants: 2, served: 8, irrelevant: 5 }));
  const comp = [1000, 1500, 2000, 2500, 3000].map((cents, i) => ({ cents, url: `https://c.com/${i}`, source: "c.com", quote: `$${cents / 100}` }));
  const quoted = [{ stance: "wants" as const, url: "https://v.com/1", quote: "I would pay for this" }, { stance: "served" as const, url: "https://v.com/2", quote: "we already use X" }];

  it("uses the recorded base rate, or a published category rate when one matches", () => {
    expect(baseRate("a wedding budget planner").rate).toBe(REAL.conversion);
    expect(baseRate("a skincare routine kit").rate).toBe(0.0538);
  });

  it("applies the recorded price response against the competitor median, bounded", () => {
    expect(median([3, 1, 2])).toBe(2);
    expect(priceFactor(2000, 2000)).toBe(1);
    expect(priceFactor(4000, 2000)).toBeCloseTo(Math.pow(2, REAL.elasticity));
    expect(priceFactor(1, 1_000_000)).toBe(2);
    expect(priceFactor(1_000_000, 1)).toBe(0.5);
    expect(priceFactor(2000, null)).toBe(1);
  });

  it("gives the evidence signals no weight when the backtest gave them none", () => {
    const v = verdict({ idea: "a planner", price_cents: 4000, sentiment: enough, competitor: comp, quoted, world_score: 7, fit });
    expect(v.adjustment).toBe(0);
    expect(v.rate).toBeCloseTo(REAL.conversion * Math.pow(2, REAL.elasticity));
    expect(v.per_1000.sales).toBeCloseTo(v.rate * 1000);
    expect(v.per_1000.lo).toBeLessThan(v.per_1000.sales);
    expect(v.per_1000.hi).toBeGreaterThan(v.per_1000.sales);
    expect(v.per_1000.revenue_cents).toBe(Math.round(v.rate * 1000 * 4000));
    expect(v.cls).toBe("chance");
    expect(v.fail[0].text).toContain("5 of 5 competing prices found are below yours");
    expect(v.work?.quote).toBe("I would pay for this");
  });

  it("bounds the adjustment when the signals do carry weight", () => {
    const on: Fit = { ...fit, use_evidence: true, means: { wants: 0, complains: 0, served: 0, hostile: 0, price_position: 0 }, sds: { wants: 0.1, complains: 0.1, served: 0.1, hostile: 0.1, price_position: 1 }, weights: { wants: 5, complains: 0, served: 0, hostile: -5, price_position: 0 } };
    const f = features(aggregate(stances({ wants: 9, served: 1 })), 1000, []);
    expect(evidenceAdjustment(f, on)).toBe(ADJ_BOUND);
    expect(evidenceAdjustment(features(aggregate(stances({ hostile: 9, served: 1 })), 1000, []), on)).toBe(-ADJ_BOUND);
    expect(evidenceAdjustment(f, fit)).toBe(0);
  });

  it("can say no, and stays 'unclear' without enough evidence or outside the backtested prices", () => {
    expect(verdict({ idea: "x", price_cents: 1000, sentiment: enough, competitor: [], quoted, world_score: 3, fit }).cls).toBe("weak");
    const thin = verdict({ idea: "x", price_cents: 1000, sentiment: aggregate(stances({ served: 3, irrelevant: 20 })), competitor: [], quoted, world_score: 9, fit });
    expect(thin.cls).toBe("unclear");
    expect(thin.line).toContain("not enough evidence");
    const far = verdict({ idea: "x", price_cents: 20000, sentiment: enough, competitor: [], quoted, world_score: 9, fit });
    expect(far.cls).toBe("unclear");
    expect(far.in_range).toBe(false);
  });

  it("ships a fit that follows its own rule", () => {
    expect(FIT.n).toBe(19);
    expect(FIT.use_evidence).toBe(FIT.loo.both >= FIT.loo.world + 0.1);
    if (!FIT.use_evidence) expect(Object.values(FIT.weights).every((w) => w === 0)).toBe(true);
    expect(FIT.record.weak.n + FIT.record.unclear.n + FIT.record.chance.n).toBe(19);
  });
});
