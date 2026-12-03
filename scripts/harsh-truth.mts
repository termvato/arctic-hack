// Usage: npx tsx scripts/harsh-truth.mts <tree_id> [--refresh]
// Researches a stored idea on the live web (Keenable), runs the sentiment pass and prints the human-market verdict.
// Result is cached in data/evidence/<tree_id>.json (what GET /api/evidence serves).
import fs from "node:fs";
if (fs.existsSync(".env.local")) process.loadEnvFile(".env.local");
process.env.DATA_SOURCE = "live";
const { evidenceFor } = await import("../src/evidence/index");
const ev = await evidenceFor(process.argv[2], { refresh: process.argv.includes("--refresh") });
if (!ev) throw new Error("no such idea, or it has no first-generation versions");
const v = ev.verdict;
console.log(`${ev.idea}  at ${(ev.price_cents / 100).toFixed(2)}`);
console.log(v.line);
console.log(`per 1,000 visitors: ${v.per_1000.sales.toFixed(1)} sales (${v.per_1000.lo.toFixed(1)}-${v.per_1000.hi.toFixed(1)}), revenue ${(v.per_1000.revenue_cents / 100).toFixed(0)} (${(v.per_1000.revenue_lo_cents / 100).toFixed(0)}-${(v.per_1000.revenue_hi_cents / 100).toFixed(0)})`);
console.log(`base ${v.base.rate} (${v.base.source}); price factor ${v.price_factor.toFixed(2)}; competitor median ${v.competitor_median_cents}; adjustment ${v.adjustment}; twin score ${v.world_score?.toFixed(2)}; in range ${v.in_range}`);
console.log(`pages ${ev.sentiment.n}, relevant ${ev.sentiment.relevant}`, ev.sentiment.counts, `competitor prices ${ev.competitor.length}`);
for (const r of v.fail) console.log(" fail:", r.text, r.url ?? "", r.quote ? `"${r.quote}"` : "");
if (v.work) console.log(" work:", v.work.text, v.work.url ?? "", v.work.quote ? `"${v.work.quote}"` : "");
for (const it of ev.items.filter((i) => i.quote).slice(0, 4)) console.log(` [${it.stance}] "${it.quote}" ${it.url} (${it.date?.slice(0, 10) ?? "no date"})`);
console.log(" queries:", ev.queries);
