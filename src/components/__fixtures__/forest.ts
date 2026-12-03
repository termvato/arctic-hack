// Test helper: a multi-tree AppState built from the single-tree mock, for layout tests and local screenshots.
import type { AppState } from "@/contracts";
import { mockState } from "@/mock/seed";

const IDEAS: [string, "founder" | "discovery"][] = [
  ["I'd pay for a simple way to track freelance invoices", "founder"],
  ["Is there a checklist for launching on Product Hunt?", "discovery"],
  ["A dataset of EU grant deadlines for startups", "discovery"],
  ["Templates for Notion habit tracking for students", "founder"],
  ["A pricing calculator for indie SaaS", "discovery"],
  ["Meal-prep plans for night-shift nurses", "founder"],
];

export function forestState(n = 4, generations = [3, 2, 4, 3, 1, 3]): AppState {
  const out: AppState = { trees: [], needs: [], variants: [], buyer_types: [], twins: [], sales: [], exposures: [], reports: [], mode: "mock" };
  for (let k = 0; k < n; k++) {
    const t = `t${k + 1}`;
    const json = JSON.stringify(mockState(42 + k, generations[k % generations.length]))
      .replace(/v-(\d+-\d+)/g, `${t}v-$1`)
      .replace(/tree-1/g, `tree-${k + 1}`)
      .replace(/need-1/g, `need-${k + 1}`)
      .replace(/twin-(\d+)/g, `${t}twin-$1`)
      .replace(/bt-(\d)/g, `${t}bt-$1`);
    const s = JSON.parse(json) as AppState;
    const [text, origin] = IDEAS[k % IDEAS.length];
    const created_at = new Date(Date.parse("2026-12-03T09:00:00Z") + k * 3_600_000).toISOString();
    s.trees[0] = { ...s.trees[0], title: text.slice(0, 32), origin, created_at };
    s.needs[0] = { ...s.needs[0], text, origin, created_at, source_url: origin === "discovery" ? "https://example.com/post" : null };
    for (const key of ["trees", "needs", "variants", "buyer_types", "twins", "sales", "exposures", "reports"] as const)
      (out[key] as unknown[]).push(...(s[key] as unknown[]));
  }
  return out;
}
