// Blind backtest of the evidence signals behind the "Harsh truth" verdict, and the fit of their weights.
// Usage: npx tsx scripts/harsh-truth-backtest.mts     (needs data/backtest.json from scripts/backtest.mts)
// For each of the 19 recorded launches: Keenable Time Machine searches as of the day before launch -> sentiment over
// those snippets -> signals. Then leave-one-out ridge regressions of the outcome rank on (a) price, (b) the market
// twin's score, (c) the evidence signals, (d) twin + signals. The signals get weight in the verdict only if (d) beats
// (b) leave-one-out by at least 0.1 rank correlation. Writes src/evidence/fit.json and data/harsh-truth-backtest.json.
// Responses are cached in data/cache/, so a rerun is free. Keys come from .env.local and are never printed.
import fs from "node:fs";

if (fs.existsSync(".env.local")) process.loadEnvFile(".env.local");
process.env.DATA_SOURCE = "live";

const { EVENTS, asOf } = await import("../src/backtest/events");
const { spearman, ranks } = await import("../src/backtest/score");
const { gather, rate, searches } = await import("../src/evidence/index");
const { aggregate, features, classify, FEATURES } = await import("../src/evidence/verdict");
type Features = Record<(typeof FEATURES)[number], number>;

const bt = JSON.parse(fs.readFileSync("data/backtest.json", "utf8")) as { methods: { id: string; spearman: { est: number } }[]; events: { id: string; world: { p_buy: number } }[] };
const pBuy = new Map(bt.events.map((e) => [e.id, e.world.p_buy]));
const host = (u: string) => new URL(u).hostname.replace(/^www\./, "");

const rows: { id: string; name: string; label: string; outcome: number; price: number; world: number; f: Features; n: number; relevant: number; counts: Record<string, number>; prices: number; leaks: number }[] = [];
for (const e of EVENTS) {
  const as_of = asOf(e);
  const q = { demand: e.demand_query, competitors: e.competitor_query };
  const items = await gather(q, as_of, [host(e.url)]);
  const rated = await rate(`${e.pitch} (for ${e.audience})`, e.price_cents, items);
  const s = aggregate(rated.items.map((i) => i.stance));
  const leaks = items.filter((i) => i.date && Date.parse(i.date) > Date.parse(as_of)).length;
  rows.push({ id: e.id, name: e.name, label: e.label, outcome: e.outcome_usd, price: e.price_cents, world: Math.log(e.price_cents * pBuy.get(e.id)!), f: features(s, e.price_cents, rated.competitor.map((c) => c.cents)), n: s.n, relevant: s.relevant, counts: s.counts, prices: rated.competitor.length, leaks });
  console.log(`${e.name.padEnd(30)} ${e.label.padEnd(8)} items ${String(s.n).padStart(2)} relevant ${String(s.relevant).padStart(2)} wants ${s.counts.wants} served ${s.counts.served} complains ${s.counts.complains} hostile ${s.counts.hostile} prices ${rated.competitor.length} (searches: ${searches(q).length})`);
}

// ---- leave-one-out ridge on the standardised outcome rank ----
const n = rows.length;
const yr = ranks(rows.map((r) => r.outcome));
const ym = yr.reduce((a, b) => a + b, 0) / n, ys = Math.sqrt(yr.reduce((a, b) => a + (b - ym) ** 2, 0) / n);
const y = yr.map((v) => (v - ym) / ys);
const LAMBDA = 1; // ridge strength on standardised columns; not tuned

function solve(A: number[][], b: number[]): number[] {
  const m = b.length, M = A.map((r, i) => [...r, b[i]]);
  for (let c = 0; c < m; c++) {
    let p = c;
    for (let r = c + 1; r < m; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    [M[c], M[p]] = [M[p], M[c]];
    for (let r = 0; r < m; r++) {
      if (r === c) continue;
      const f = M[r][c] / M[c][c];
      for (let k = c; k <= m; k++) M[r][k] -= f * M[c][k];
    }
  }
  return M.map((r, i) => r[m] / M[i][i]);
}
function ridge(X: number[][], yy: number[]) {
  const d = X[0].length, k = X.length;
  const mu = Array.from({ length: d }, (_, j) => X.reduce((a, r) => a + r[j], 0) / k);
  const sd = Array.from({ length: d }, (_, j) => Math.sqrt(X.reduce((a, r) => a + (r[j] - mu[j]) ** 2, 0) / k));
  const Z = X.map((r) => r.map((v, j) => (sd[j] > 0 ? (v - mu[j]) / sd[j] : 0)));
  const b0 = yy.reduce((a, b) => a + b, 0) / k;
  const A = Array.from({ length: d }, (_, i) => Array.from({ length: d }, (_, j) => Z.reduce((a, r) => a + r[i] * r[j], 0) + (i === j ? LAMBDA : 0)));
  const w = solve(A, Array.from({ length: d }, (_, j) => Z.reduce((a, r, i) => a + r[j] * (yy[i] - b0), 0)));
  return { mu, sd, w, predict: (x: number[]) => b0 + x.reduce((a, v, j) => a + w[j] * (sd[j] > 0 ? (v - mu[j]) / sd[j] : 0), 0) };
}
const fv = (r: (typeof rows)[number]) => FEATURES.map((k) => r.f[k]);
const MODELS: Record<string, (r: (typeof rows)[number]) => number[]> = {
  price: (r) => [Math.log(r.price)],
  world: (r) => [r.world],
  evidence: fv,
  both: (r) => [r.world, ...fv(r)],
};
const loo: Record<string, number> = {};
for (const [name, cols] of Object.entries(MODELS)) {
  const pred = rows.map((r, i) => {
    const keep = rows.map((_, j) => j).filter((j) => j !== i);
    return ridge(keep.map((j) => cols(rows[j])), keep.map((j) => y[j])).predict(cols(r));
  });
  loo[name] = spearman(pred, rows.map((r) => r.outcome));
}
const use_evidence = loo.both >= loo.world + 0.1;
const full = ridge(rows.map(MODELS.both), y);
const fullEv = ridge(rows.map(fv), y);
const zero = Object.fromEntries(FEATURES.map((k) => [k, 0])) as Features;
const obj = (xs: number[]) => Object.fromEntries(FEATURES.map((k, j) => [k, Number(xs[j].toFixed(4))])) as Features;

// ---- classes on the twin's score: cut points at the terciles; record is leave-one-out (cuts from the other 18) ----
const tercile = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  const q = (p: number) => { const pos = (s.length - 1) * p, i = Math.floor(pos); return i + 1 < s.length ? s[i] + (s[i + 1] - s[i]) * (pos - i) : s[i]; };
  return { low: q(1 / 3), high: q(2 / 3) };
};
const record = { weak: { n: 0, strong: 0, middling: 0, weak: 0 }, unclear: { n: 0, strong: 0, middling: 0, weak: 0 }, chance: { n: 0, strong: 0, middling: 0, weak: 0 } };
rows.forEach((r, i) => {
  const c = classify(r.world, tercile(rows.filter((_, j) => j !== i).map((x) => x.world)));
  record[c].n++;
  record[c][r.label as "strong" | "middling" | "weak"]++;
});
const m = (id: string) => bt.methods.find((x) => x.id === id)!.spearman.est;
const r2 = (x: number) => Number(x.toFixed(3));
const fit = {
  n,
  generated_at: new Date().toISOString(),
  loo: { price: r2(loo.price), world: r2(loo.world), evidence: r2(loo.evidence), both: r2(loo.both) },
  in_sample: { price: r2(m("price")), world: r2(m("world_rpv")), naive: r2(m("naive")) },
  use_evidence,
  rule: "evidence signals get weight only if twin + signals beats the twin alone by at least 0.1 leave-one-out rank correlation",
  means: obj(full.mu.slice(1)),
  sds: obj(full.sd.slice(1)),
  weights: use_evidence ? obj(full.w.slice(1)) : zero,
  cuts: (({ low, high }) => ({ low: r2(low), high: r2(high) }))(tercile(rows.map((r) => r.world))),
  price_range_cents: [Math.min(...rows.map((r) => r.price)), Math.max(...rows.map((r) => r.price))],
  record,
};
fs.writeFileSync("src/evidence/fit.json", JSON.stringify(fit, null, 1) + "\n");
fs.writeFileSync("data/harsh-truth-backtest.json", JSON.stringify({ fit, would_be_weights: { both: obj(full.w.slice(1)), evidence_only: obj(fullEv.w) }, rows }, null, 1) + "\n");
console.log("\nleave-one-out rank correlation with what happened (n = " + n + "):", fit.loo);
console.log("in-sample, from data/backtest.json:", fit.in_sample);
console.log("evidence signals used:", use_evidence, "| weights if they were used:", obj(full.w.slice(1)));
console.log("univariate rank correlation of each signal with the outcome:", Object.fromEntries(FEATURES.map((k) => [k, r2(spearman(rows.map((r) => r.f[k]), rows.map((r) => r.outcome)))])));
console.log("class record (leave-one-out cuts):", JSON.stringify(record));
console.log("pages dated after as_of:", rows.reduce((a, r) => a + r.leaks, 0));
