import { expect, test } from "vitest";
import { AppState, Variant, type Need } from "@/contracts";
import { AXES, axisEffects, balancedDesign, copyPrompt, designCombinations, levelsOf, levelsPrompt, MAX_PRICE_CENTS, mockLevels, parseCopy, parseLevels, parseProposal, proposePrompt, variantsLane, type Axis, type Combo } from "@/variants";
import oldTree from "./__fixtures__/old-tree.json";

const founder = (id: string, text: string): Need => ({ id, tree_id: "tree-x", text, source_url: null, origin: "founder", created_at: "2026-12-03T10:00:00Z" });
const phone = founder("need-phone", "refurbished iPhone 13 for 200$");
const plan = founder("need-plan", "A simple way to track freelance invoices");

/** Count of each level per axis, and the worst deviation of pairwise co-occurrence from uniform. */
function balance(rows: Combo[], sizes: Combo) {
  const counts = AXES.map((a) => Array.from({ length: sizes[a] }, (_, l) => rows.filter((r) => r[a] === l).length));
  let worstPair = 0;
  for (let i = 0; i < AXES.length; i++)
    for (let j = i + 1; j < AXES.length; j++) {
      const [a, b] = [AXES[i], AXES[j]];
      const e = rows.length / (sizes[a] * sizes[b]);
      for (let x = 0; x < sizes[a]; x++) for (let y = 0; y < sizes[b]; y++) worstPair = Math.max(worstPair, Math.abs(rows.filter((r) => r[a] === x && r[b] === y).length - e));
    }
  return { counts, worstPair };
}

test("balanced design: every level equally often, pairs close to uniform, no repeats, seeded", () => {
  for (const [sizes, n] of [[{ audience: 4, format: 3, pitch: 3, price: 4 }, 24], [{ audience: 3, format: 3, pitch: 3, price: 4 }, 24], [{ audience: 4, format: 3, pitch: 3, price: 4 }, 20]] as const) {
    const rows = balancedDesign(sizes, n, "s1");
    const { counts, worstPair } = balance(rows, sizes);
    for (const c of counts) expect(Math.max(...c) - Math.min(...c)).toBeLessThanOrEqual(1);
    expect(worstPair).toBeLessThan(1); // e.g. 4 x 4 cells of 24: every cell 1 or 2; cheapest price never tied to one audience
    expect(new Set(rows.map((r) => JSON.stringify(r))).size).toBe(n);
    expect(balancedDesign(sizes, n, "s1")).toEqual(rows);
  }
  expect(balancedDesign({ audience: 4, format: 3, pitch: 3, price: 4 }, 24, "s2")).not.toEqual(balancedDesign({ audience: 4, format: 3, pitch: 3, price: 4 }, 24, "s1"));
});

test("first generation of an offer: 24 balanced combinations of the typed product, levels stored", async () => {
  const vs = await variantsLane.generate(phone, 24);
  expect(vs).toHaveLength(24);
  for (const v of vs) expect(() => Variant.parse(v)).not.toThrow();
  expect(vs.every((v) => v.product_type === "other" && /iphone 13/i.test(v.title) && v.levels)).toBe(true);
  const ids = AXES.map((a) => [...new Set(vs.map((v) => v.levels![a].id))]);
  expect(ids.map((x) => x.length)).toEqual([4, 3, 3, 4]);
  expect(ids[3]).toEqual(expect.arrayContaining(["price:12000", "price:16000", "price:20000", "price:25000"]));
  const rows = vs.map((v) => Object.fromEntries(AXES.map((a, i) => [a, ids[i].indexOf(v.levels![a].id)])) as Combo);
  const { counts, worstPair } = balance(rows, { audience: 4, format: 3, pitch: 3, price: 4 });
  for (const c of counts) expect(Math.max(...c) - Math.min(...c)).toBeLessThanOrEqual(1);
  expect(worstPair).toBeLessThan(1);
  // Copy is written for the combination: its audience and its format are on the page.
  for (const v of vs) expect(`${v.title} ${v.pitch}`).toContain(v.levels!.format.label);
  for (const v of vs) expect(v.pitch).toContain(v.audience);
});

test("prices stay within bounds at the cap and at the floor", async () => {
  const { priceLevels } = await import("@/variants");
  expect(priceLevels(MAX_PRICE_CENTS).every((l) => l.cents! <= MAX_PRICE_CENTS)).toBe(true);
  expect(priceLevels(100).map((l) => l.cents)).toEqual([100, 200, 300, 400]); // rounding would collapse them to EUR 1
  const big = await variantsLane.generate(founder("need-car", "a used car for 5000 euros"), 24);
  expect(big.every((v) => v.price_cents >= 100 && v.price_cents <= MAX_PRICE_CENTS)).toBe(true);
  let parent = big[0];
  for (let g = 0; g < 6; g++) [parent] = (await variantsLane.mutate(parent, 4, { focus: "price" })).filter((k) => k.changed_axes!.includes("price"));
  expect(parent.price_cents).toBeLessThanOrEqual(MAX_PRICE_CENTS);
});

test("recombination: audience and format from the parent, pitch and price from the partner, changed axes recorded", async () => {
  const vs = await variantsLane.generate(phone, 24);
  const a = vs[0];
  const b = vs.find((v) => v.levels!.pitch.id !== a.levels!.pitch.id && v.levels!.price.id !== a.levels!.price.id && v.levels!.audience.id !== a.levels!.audience.id)!;
  const [cross, single] = await variantsLane.mutate(a, 2, { partners: [b], focus: "audience", need: phone });
  expect(cross.levels).toEqual({ audience: a.levels!.audience, format: a.levels!.format, pitch: b.levels!.pitch, price: b.levels!.price });
  expect(cross.changed_axes).toEqual(["pitch", "price"]);
  expect(cross.mutation).toMatch(/^cross: pitch -> .+, price \d+ -> \d+$/);
  expect(cross.price_cents).toBe(b.price_cents);
  expect(cross.product_type).toBe("other");
  expect(/iphone 13/i.test(cross.title)).toBe(true);
  expect(single.changed_axes).toEqual(["audience"]);
  expect(single.levels!.audience.id).not.toBe(a.levels!.audience.id);
});

test("backward compatible: a stored tree without levels loads, breeds and is skipped by axisEffects", async () => {
  const s = AppState.parse(oldTree);
  expect(s.variants.every((v) => v.levels === undefined && v.changed_axes === undefined)).toBe(true);
  expect(levelsOf(s.variants[0])).toMatchObject({ audience: { label: "students" }, price: { id: "price:20000" } });
  const kids = await variantsLane.mutate(s.variants[0], 2, { partners: [s.variants[1]], focus: "format" });
  for (const k of kids) {
    expect(() => Variant.parse(k)).not.toThrow();
    expect(k.levels).toBeTruthy();
    expect(k.changed_axes!.length).toBeGreaterThan(0);
    expect(k.product_type).toBe("other");
  }
  const e = axisEffects(s.variants, s);
  expect(e).toMatchObject({ used: 0, skipped: 3, top: null });
  expect(() => AppState.parse(JSON.parse(JSON.stringify({ ...s, variants: [...s.variants, ...kids] })))).not.toThrow();
});

test("axisEffects recovers the true ordering on a synthetic balanced design", () => {
  const sizes = { audience: 4, format: 3, pitch: 3, price: 4 };
  // True additive buy rates: price matters most, then audience, then format; pitch not at all.
  const eff: Record<Axis, number[]> = { price: [0.3, 0.2, 0.1, 0], audience: [0, 0.05, 0.1, 0.15], format: [0.04, 0, 0.08], pitch: [0, 0, 0] };
  const rows = balancedDesign(sizes, 24, "synthetic");
  const variants = rows.map((r, i) => ({ id: `v${i}`, levels: Object.fromEntries(AXES.map((a) => [a, { id: `${a}:${r[a]}`, label: `${a} ${r[a]}` }])) as Variant["levels"] }));
  const visits = 400;
  const rate = (r: Combo) => 0.1 + AXES.reduce((s, a) => s + eff[a][r[a]], 0);
  const decisions = rows.flatMap((r, i) => Array.from({ length: visits }, (_, k) => ({ variant_id: `v${i}`, buy: k < Math.round(rate(r) * visits) })));
  const e = axisEffects(variants, { decisions });
  const spread = Object.fromEntries(e.axes.map((a) => [a.axis, a.spread!]));
  expect(e.top).toBe("price");
  expect(spread.price).toBeGreaterThan(spread.audience);
  expect(spread.audience).toBeGreaterThan(spread.format);
  expect(spread.format).toBeGreaterThan(spread.pitch);
  expect(spread.pitch).toBeLessThan(0.02);
  const order = (axis: Axis) => e.axes.find((a) => a.axis === axis)!.levels.map((l) => l.id);
  expect(order("price")).toEqual(["price:0", "price:1", "price:2", "price:3"]);
  expect(order("audience")).toEqual(["audience:3", "audience:2", "audience:1", "audience:0"]);
  expect(order("format")).toEqual(["format:2", "format:0", "format:1"]);
  const lv = e.axes[0].levels[0];
  expect(lv.visits).toBe(lv.variants * visits);
  expect(lv.rate).toBeCloseTo(lv.buys / lv.visits);
  // Same answer from sales and exposures.
  const sales = decisions.filter((d) => d.buy).map((d) => ({ variant_id: d.variant_id }));
  expect(axisEffects(variants, { sales, exposures: variants.map((v) => ({ variant_id: v.id, views: visits })) })).toEqual(e);
});

test("live prompts and parsers: levels grounded in the idea, copy per combination, offers keep the product", () => {
  const brief = { kind: "offer" as const, product: "refurbished iPhone 13 for 200$", anchor_cents: 20000 };
  const fb = mockLevels(phone, brief);
  const lp = levelsPrompt(phone, brief, ["students on a budget", "parents buying a first phone"]);
  expect(lp).toContain("refurbished iPhone 13");
  expect(lp).toContain("students on a budget");
  expect(lp).not.toContain("typical_price_cents"); // the typed price anchors the prices
  const lv = parseLevels(
    { audiences: ["students on a budget", { label: "parents buying a first phone" }, "", "students on a budget"], formats: [{ label: "grade A, 128 GB", note: "like new" }, { label: "bundle with case" }, 42], angles: [{ label: "saves money", note: "half the price of new" }, { label: "saves money" }] },
    brief,
    fb,
  );
  expect(lv.audience.map((l) => l.label)).toEqual(["students on a budget", "parents buying a first phone", fb.audience[0].label]);
  expect(lv.format.map((l) => l.label)).toEqual(["grade A, 128 GB", "bundle with case", fb.format[0].label]);
  expect(lv.format.every((l) => l.product_type === "other")).toBe(true);
  expect(lv.pitch).toHaveLength(3);
  expect(lv.price.map((l) => l.cents)).toEqual([12000, 16000, 20000, 25000]);
  expect(parseLevels("not json", brief, fb)).toEqual(fb);
  // Digital: invalid product types are dropped; a model price anchors ideas with no typed price.
  const dig = parseLevels({ formats: [{ label: "sheet", product_type: "spreadsheet" }, { label: "tracker", product_type: "template" }], typical_price_cents: 1500 }, { kind: "digital", product: plan.text, anchor_cents: null }, mockLevels(plan, { kind: "digital", product: plan.text, anchor_cents: null }));
  expect(dig.format[0]).toMatchObject({ label: "tracker", product_type: "template" });
  expect(dig.price.map((l) => l.cents)).toEqual([900, 1200, 1500, 1900]);

  const combos = designCombinations(lv, 6, "c");
  const cp = copyPrompt(phone, brief, combos);
  for (const c of combos) expect(cp).toContain(`audience: ${c.audience.label}; format: ${c.format.label}`);
  expect(cp).toContain("€160");
  const copy = parseCopy({ variants: [{ title: "Grade A phone for students", pitch: "Like new." }, { title: "iPhone 13 bundle", pitch: "With case." }, { title: "" }] }, 3, "refurbished iPhone 13");
  expect(copy[0]!.title).toBe("Refurbished iPhone 13: Grade A phone for students");
  expect(copy[1]!.title).toBe("iPhone 13 bundle");
  expect(copy[2]).toBeNull();
  expect(parseCopy(null, 2, null)).toEqual([null, null]);

  const v = { title: "iPhone 13, as is", audience: "students", price_cents: 20000, pitch: "Cheap." };
  expect(proposePrompt("format", v, ["as is", "premium bundle"], true)).toContain("Already tested: as is; premium bundle");
  expect(parseProposal({ label: "with a new battery", note: "battery replaced" }, "format", true, ["as is"])).toMatchObject({ id: "format:with-a-new-battery", product_type: "other" });
  expect(parseProposal({ label: "As is" }, "format", true, ["as is"])).toBeNull(); // repeats a tested level
  expect(parseProposal({ label: "a guide", product_type: "essay" }, "format", false, [])).toBeNull();
});
