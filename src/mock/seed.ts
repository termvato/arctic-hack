// Deterministic demo state (DATA_SOURCE=mock). Lets the dashboard and every lane work offline.
import type { AppState, Variant, Twin, Sale, Exposure, GenerationReport, BuyerType } from "@/contracts";

function rng(seed: number) {
  return () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
}

const PRODUCTS: [Variant["product_type"], string, string][] = [
  ["template", "Freelance Invoice Tracker", "freelance designers"],
  ["guide", "Pricing Your First SaaS", "indie hackers"],
  ["checklist", "Launch-Day Checklist", "first-time founders"],
  ["dataset", "EU Grant Deadlines 2027", "startup founders in the EU"],
];

export function mockState(seed = 42, generations = 3): AppState {
  const r = rng(seed);
  const t0 = Date.parse("2026-12-03T10:00:00Z");
  const iso = (min: number) => new Date(t0 + min * 60_000).toISOString();
  const tree_id = "tree-1";
  const need_id = "need-1";
  const variants: Variant[] = [];
  const sales: Sale[] = [];
  const exposures: Exposure[] = [];
  const reports: GenerationReport[] = [];

  const mk = (gen: number, parent: Variant | null, i: number): Variant => {
    const [product_type, baseTitle, audience] = parent
      ? [parent.product_type, parent.title, parent.audience]
      : PRODUCTS[i % PRODUCTS.length];
    const price = parent ? Math.max(300, Math.round(parent.price_cents * (0.6 + r() * 0.8) / 100) * 100) : (5 + Math.floor(r() * 25)) * 100;
    const p = Math.min(0.6, Math.max(0.01, 0.35 - price / 10000 + (r() - 0.5) * 0.1));
    return {
      id: `v-${gen}-${i}`,
      tree_id,
      need_id,
      parent_id: parent?.id ?? null,
      generation: gen,
      product_type,
      title: parent ? `${baseTitle.replace(/ v\d+$/, "")} v${gen + 1}` : baseTitle,
      pitch: `A ready-to-use ${product_type} for ${audience}.`,
      price_cents: price,
      audience,
      content_md: `# ${baseTitle}\n\n(mock content)`,
      mutation: parent ? `price ${parent.price_cents / 100} -> ${price / 100}` : null,
      sim: { p_buy: Number(p.toFixed(3)), uncertainty: Number((0.15 / (gen + 1) * (0.5 + r())).toFixed(3)) },
      status: "sim",
      creem_product_id: null,
      checkout_url: null,
    };
  };

  let parents: Variant[] = [];
  for (let gen = 0; gen < generations; gen++) {
    const batch: Variant[] = gen === 0
      ? Array.from({ length: 12 }, (_, i) => mk(0, null, i))
      : parents.flatMap((p, k) => Array.from({ length: 3 }, (_, j) => mk(gen, p, k * 3 + j)));
    batch.sort((a, b) => b.sim!.p_buy - a.sim!.p_buy);
    const live = batch.slice(0, 6);
    const rows: GenerationReport["rows"] = [];
    for (const v of batch) {
      if (!live.includes(v)) continue;
      v.status = "live";
      v.creem_product_id = `prod_mock_${v.id}`;
      v.checkout_url = `https://example.com/checkout/${v.id}`;
      const views = 8 + Math.floor(r() * 12);
      const trueP = Math.min(0.9, Math.max(0, v.sim!.p_buy * (0.5 + r()) + (gen === 0 ? 0.1 : 0)));
      let n = 0;
      for (let k = 0; k < views; k++) if (r() < trueP) n++;
      exposures.push({ variant_id: v.id, source: "human", views });
      for (let k = 0; k < n; k++) sales.push({ id: `sale-${v.id}-${k}`, variant_id: v.id, source: r() < 0.3 ? "agent" : "human", amount_cents: v.price_cents, at: iso(gen * 60 + k) });
      rows.push({ variant_id: v.id, predicted_p_buy: v.sim!.p_buy, real_views: views, real_sales: n, real_rate: n / views });
    }
    const ranked = [...rows].sort((a, b) => b.real_sales - a.real_sales);
    const winners = ranked.slice(0, 2).filter((x) => x.real_sales > 0).map((x) => x.variant_id);
    const killed = rows.filter((x) => x.real_sales === 0).map((x) => x.variant_id);
    for (const v of batch) {
      if (winners.includes(v.id)) v.status = "winner";
      else if (killed.includes(v.id) || v.status === "sim") v.status = v.status === "sim" ? "sim" : "dead";
    }
    variants.push(...batch);
    const err = rows.reduce((a, x) => a + Math.abs(x.predicted_p_buy - (x.real_rate ?? 0)), 0) / Math.max(1, rows.length);
    reports.push({ tree_id, generation: gen, rows, error: Number((0.3 * Math.pow(0.55, gen) + err * 0.02).toFixed(3)), twins_alive: Math.round(50 / (gen + 1.5)), killed, cloned: winners });
    parents = batch.filter((v) => winners.includes(v.id));
    if (!parents.length) parents = [batch[0]];
  }

  const twins: Twin[] = Array.from({ length: 50 }, (_, i) => {
    const died = i < 50 - reports.at(-1)!.twins_alive ? 1 + (i % generations) : null;
    return { id: `twin-${i}`, tree_id, weight: died ? 0 : 1 / reports.at(-1)!.twins_alive, alive: !died, params: { wtp_scale: 0.5 + r(), price_elasticity: 0.5 + 2 * r(), interest: r() }, born_generation: 0, died_generation: died };
  });

  const buyer_types: BuyerType[] = [
    { id: "bt-1", need_id, label: "budget freelancer", kind: "human", share: 0.4, wtp_median_cents: 900, wtp_spread: 0.5, cares_about: ["price"], evidence_urls: ["https://example.com/a"] },
    { id: "bt-2", need_id, label: "busy agency owner", kind: "human", share: 0.35, wtp_median_cents: 2900, wtp_spread: 0.6, cares_about: ["time", "trust"], evidence_urls: ["https://example.com/b"] },
    { id: "bt-3", need_id, label: "procurement agent", kind: "agent", share: 0.25, wtp_median_cents: 1500, wtp_spread: 0.3, cares_about: ["spec match", "price"], evidence_urls: ["https://example.com/c"] },
  ];

  return {
    trees: [{ id: tree_id, title: "Freelance invoicing", origin: "founder", created_at: iso(0), generation: generations - 1 }],
    needs: [{ id: need_id, tree_id, text: "I'd pay for a simple way to track freelance invoices", source_url: null, origin: "founder", created_at: iso(0) }],
    variants, buyer_types, twins, sales, exposures, reports, mode: "mock",
  };
}
