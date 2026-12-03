// Sim-to-real check for the synthetic-human panel (docs/SYNTHETIC_HUMANS.md).
// Runs the panel (src/sim-buyers/humans.ts, same prompts and mapping as the app) on products a real store sold at 5
// different prices (src/components/sameItem.ts, REES46) and compares with what real shoppers did: level and shape.
// Fits the one-number level calibration, tests it leave-one-product-out, and writes src/sim-buyers/humans.calibration.json.
//
//   set -a; . ./.env.local; set +a
//   npx tsx scripts/synthetic-humans-check.mts [people_per_price=50]      # resumes from data/humans-check/rows.jsonl
//   npx tsx scripts/synthetic-humans-check.mts --analyse                  # no calls, just refit from the stored rows
import fs from "node:fs";
import type { BuyerType, Variant } from "../src/contracts/index";
import { SAME_ITEM } from "../src/components/sameItem";
import { KAPPA0_CAP } from "../src/world/index";
import { runPanel, PANEL_ENGINE } from "../src/sim-buyers/humans";
import { fitOffset, priorVisits, smooth, spearman, wilson, type Cell, type HumanRow } from "../src/sim-buyers/humanMath";

const DIR = "data/humans-check", ROWS = `${DIR}/rows.jsonl`, OUT = "src/sim-buyers/humans.calibration.json";
const SKIP = new Set(["1307310"]); // Acer laptop: dropped from the app's challenge too
const N = Number(process.argv.find((a) => /^\d+$/.test(a)) ?? 50);
const analyseOnly = process.argv.includes("--analyse");
fs.mkdirSync(DIR, { recursive: true });

type Stored = HumanRow & { product: string; level: number };
const stored: Stored[] = fs.existsSync(ROWS) ? fs.readFileSync(ROWS, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l) as Stored) : [];

const items = SAME_ITEM.items.filter((it) => !SKIP.has(String(it.id)));
const cents = (p: number) => Math.round(p * 100);

/** Visitors to this product's page: two plain buyer types around the prices the store really charged. Assumed. */
function typesFor(it: (typeof items)[number]): BuyerType[] {
  const mid = it.levels.map((l) => l.price).sort((a, b) => a - b)[2];
  const base = { need_id: `check-${it.id}`, kind: "human" as const, wtp_spread: 0.25, evidence_urls: [] };
  return [
    { ...base, id: `bt-${it.id}-a`, label: `is shopping for a ${it.kind}`, share: 0.6, wtp_median_cents: cents(mid), cares_about: ["reliability", "a known brand", "fair price"] },
    { ...base, id: `bt-${it.id}-b`, label: `would like a new ${it.kind}, but only at a good price`, share: 0.4, wtp_median_cents: cents(mid * 0.9), cares_about: ["lowest price", "good enough quality"] },
  ];
}
const variantFor = (it: (typeof items)[number], level: number): Variant => ({
  id: `check-${it.id}-${level}`, tree_id: "check", need_id: `check-${it.id}`, parent_id: null, generation: 0, product_type: "other",
  title: `${it.brand.charAt(0).toUpperCase() + it.brand.slice(1)} ${it.kind}`,
  pitch: `A current ${it.brand} ${it.kind} from a large online electronics and appliance store. New, in stock, standard delivery and returns.`,
  price_cents: cents(it.levels[level].price), audience: "", content_md: "", mutation: null, sim: null, status: "live", creem_product_id: null, checkout_url: null,
});

if (!analyseOnly) {
  for (const it of items) {
    for (let level = 0; level < it.levels.length; level++) {
      const have = stored.filter((r) => r.product === String(it.id) && r.level === level).length;
      if (have >= N * 0.9) continue;
      // The same seed for every price of a product: the same people see each price, so the price response is paired.
      const res = await runPanel({ variants: [variantFor(it, level)], buyer_types: typesFor(it), n: N, seed: Number(it.id) });
      const rows = res.rows.map((r) => ({ ...r, product: String(it.id), level }));
      for (let i = stored.length - 1; i >= 0; i--) if (stored[i].product === String(it.id) && stored[i].level === level) stored.splice(i, 1);
      stored.push(...rows);
      fs.writeFileSync(ROWS, stored.map((r) => JSON.stringify(r)).join("\n") + "\n");
      console.log(`${it.brand} ${it.kind} @ ${it.levels[level].price}: ${rows.filter((r) => r.decision === "buy").length}/${rows.length} buy, ${rows.filter((r) => r.decision === "consider").length} consider, skipped ${res.skipped}${res.last_error ? ` (${res.last_error})` : ""}, ${res.calls} calls, ${Math.round(res.ms / 1000)} s`);
    }
  }
}

// ---- analysis ----
const pct = (x: number) => `${(100 * x).toFixed(1)}%`;
const products = items.map((it) => {
  const levels = it.levels.map((l, level) => {
    const rows = stored.filter((r) => r.product === String(it.id) && r.level === level);
    const k = rows.filter((r) => r.decision === "buy").length, c = rows.filter((r) => r.decision === "consider").length;
    return { price: l.price, syn_n: rows.length, syn_k: k, syn_consider: c, human_n: l.n, human_k: l.k };
  });
  const synRate = levels.map((l) => (l.syn_n ? l.syn_k / l.syn_n : 0)), humRate = levels.map((l) => l.human_k / l.human_n);
  const synSoft = levels.map((l) => (l.syn_n ? (l.syn_k + 0.5 * l.syn_consider) / l.syn_n : 0));
  return {
    id: String(it.id), name: `${it.brand} ${it.kind}`, levels,
    shape_rate: spearman(synRate, humRate), // buy rate against buy rate, over the 5 prices
    shape_soft: spearman(synSoft, humRate), // buy + half of consider, against the recorded buy rate
    shape_revenue: spearman(levels.map((l, i) => l.price * synRate[i]), levels.map((l, i) => l.price * humRate[i])),
    syn_rate: levels.reduce((a, l) => a + l.syn_k, 0) / Math.max(1, levels.reduce((a, l) => a + l.syn_n, 0)),
    human_rate: levels.reduce((a, l) => a + l.human_k, 0) / levels.reduce((a, l) => a + l.human_n, 0),
  };
});
const cellsOf = (ps: typeof products): Cell[] => ps.flatMap((p) => p.levels.filter((l) => l.syn_n > 0));
const logit = (p: number) => Math.log(p / (1 - p)), inv = (x: number) => 1 / (1 + Math.exp(-x));

const offset = fitOffset(cellsOf(products));
const own = products.map((p) => fitOffset(cellsOf([p])));
const meanOwn = own.reduce((a, x) => a + x, 0) / own.length;
const offset_spread = Math.sqrt(own.reduce((a, x) => a + (x - meanOwn) ** 2, 0) / Math.max(1, own.length - 1));
const heldOut = products.map((p, i) => {
  const c = fitOffset(cellsOf(products.filter((_, j) => j !== i)));
  const hn = p.levels.reduce((a, l) => a + l.human_n, 0);
  const predicted = p.levels.reduce((a, l) => a + l.human_n * inv(logit(smooth(l.syn_k, l.syn_n)) + c), 0) / hn;
  return { id: p.id, name: p.name, offset_without_it: c, predicted_rate: predicted, recorded_rate: p.human_rate, ratio: predicted / p.human_rate };
});
const ratios = heldOut.map((h) => h.ratio).sort((a, b) => a - b);
const shapes = products.map((p) => p.shape_rate).filter((x): x is number => x !== null).sort((a, b) => a - b);
const medianShape = shapes.length ? shapes[Math.floor(shapes.length / 2)] : null;
const shape_transfers = medianShape !== null && medianShape >= 0.6 && shapes.filter((x) => x > 0).length >= Math.ceil(0.8 * products.length);

const prior_visits = priorVisits(heldOut.map((h) => h.ratio), medianShape, KAPPA0_CAP);
const prior_reason = `cap ${KAPPA0_CAP} visits x level (held-out products predicted within x${Math.exp(heldOut.map((h) => Math.abs(Math.log(h.ratio))).sort((a, b) => a - b)[Math.floor(heldOut.length / 2)]).toFixed(2)}, median) x shape (median rank correlation ${medianShape?.toFixed(2) ?? "n/a"} between synthetic and recorded price response)`;
const out = {
  calibration: { prior_visits, prior_reason, offset: Number(offset.toFixed(4)), offset_spread: Number(offset_spread.toFixed(4)), engine: PANEL_ENGINE, fitted_on: `${products.length} products x 5 recorded prices (REES46 multi-category store, Oct 2019), ${stored.length} synthetic humans`, held_out_ratio: Number(ratios[Math.floor(ratios.length / 2)].toFixed(3)), shape_transfers },
  check: { at: new Date().toISOString(), people_per_price: N, synthetic_humans: stored.length, median_shape: medianShape, products, held_out: heldOut, span_ok: stored.filter((r) => r.span_ok).length / Math.max(1, stored.length) },
};
fs.writeFileSync(OUT, JSON.stringify(out, null, 2) + "\n");

for (const p of products) {
  console.log(`\n${p.name}: synthetic ${pct(p.syn_rate)} vs recorded ${pct(p.human_rate)} | shape (rate) ${p.shape_rate?.toFixed(2) ?? "n/a"}, soft ${p.shape_soft?.toFixed(2) ?? "n/a"}, revenue ${p.shape_revenue?.toFixed(2) ?? "n/a"}`);
  for (const l of p.levels) { const [lo, hi] = wilson(l.syn_k, l.syn_n, 1.96); console.log(`  ${l.price}: synthetic ${l.syn_k}/${l.syn_n} buy (${pct(lo)}-${pct(hi)}), ${l.syn_consider} consider | recorded ${l.human_k}/${l.human_n} = ${pct(l.human_k / l.human_n)}`); }
}
console.log(`\noffset ${offset.toFixed(3)} (spread across products ${offset_spread.toFixed(3)}); median shape ${medianShape?.toFixed(2)}; shape transfers: ${shape_transfers}`);
for (const h of heldOut) console.log(`held out ${h.name}: predicted ${pct(h.predicted_rate)} vs recorded ${pct(h.recorded_rate)} (x${h.ratio.toFixed(2)})`);
console.log(`prior weight: ${prior_visits} visits per version (${prior_reason})`);
console.log(`span quoted word for word: ${pct(out.check.span_ok)}`);
