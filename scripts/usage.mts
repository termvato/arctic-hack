// Sum Claude API token usage from data/llm_usage.jsonl, per model and tag. Usage: npx tsx scripts/usage.mts
import fs from "node:fs";
const rows = fs.existsSync("data/llm_usage.jsonl") ? fs.readFileSync("data/llm_usage.jsonl", "utf8").trim().split("\n").filter(Boolean).map((l) => JSON.parse(l)) : [];
const agg = new Map<string, { calls: number; in: number; out: number }>();
for (const r of rows) {
  const k = `${r.model} ${r.tag}`;
  const a = agg.get(k) ?? { calls: 0, in: 0, out: 0 };
  a.calls++; a.in += r.in; a.out += r.out;
  agg.set(k, a);
}
console.table(Object.fromEntries(agg));
console.log(`total calls ${rows.length}, in ${rows.reduce((a, r) => a + r.in, 0)}, out ${rows.reduce((a, r) => a + r.out, 0)}`);
