import { expect, test } from "vitest";
import type { BuyerType, Variant } from "@/contracts";
import { buyerPrompt, samplePersona } from "@/buyers/agent";

const bt = (kind: BuyerType["kind"], wtp_median_cents: number): BuyerType => ({ id: `bt-${kind}`, need_id: "n", label: kind === "agent" ? "procurement agent" : "student on a budget", kind, share: 1, wtp_median_cents, wtp_spread: 0.5, cares_about: ["price"], evidence_urls: [] });

const variant = (product_type: Variant["product_type"], title: string, price_cents: number): Variant => ({
  id: "v", tree_id: "t", need_id: "n", parent_id: null, generation: 0, product_type, title, pitch: `${title}.`, price_cents, audience: "students",
  content_md: "", mutation: null, sim: null, status: "live", creem_product_id: null, checkout_url: null,
});

const phone = variant("other", "iPhone 11 64GB, Refurbished", 20000);
const pdf = variant("checklist", "Moving-out checklist (PDF)", 700);
const fixed = (x: number) => () => x;

test("an offer is described as a physical product or service, a digital product as before", () => {
  const human = samplePersona([bt("human", 900)], fixed(0.5));
  const o = buyerPrompt(phone, human);
  expect(o.system).toContain("physical product or a service");
  expect(o.system).not.toContain("one digital product");
  expect(o.prompt).toContain("The offer page:");
  expect(o.prompt).toContain("Price: €200.00\n"); // shown as it is, no "(one-time)": an offer states its own terms
  const d = buyerPrompt(pdf, human);
  expect(d.system).toContain("one digital product");
  expect(d.prompt).toContain("The product page:");
  expect(d.prompt).toContain("Price: €7.00 (one-time)");

  const agent = samplePersona([bt("agent", 900)], fixed(0.5));
  expect(buyerPrompt(phone, agent).system).toContain("an offer of a physical product or a service");
  expect(buyerPrompt(pdf, agent).system).not.toContain("physical");
});

test("the bar for buying and the reply format are the same for both kinds; the budget is never shown", () => {
  const human = samplePersona([bt("human", 25000)], fixed(0.5));
  for (const v of [phone, pdf]) {
    const { system, prompt } = buyerPrompt(v, human);
    expect(system).toContain("Most visitors leave without buying (typical conversion is 1-5%).");
    expect(system).toContain("the price is within your budget and feels worth it. Walking away is normal.");
    expect(system).toContain('{"buy": true|false');
    expect(prompt).not.toContain(String(human.budget_cents / 100));
  }
});

test("budgets follow the buyer type's willingness to pay at any size", () => {
  let s = 1;
  const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const budgets = Array.from({ length: 200 }, () => samplePersona([bt("human", 25000)], r).budget_cents).sort((a, b) => a - b);
  expect(budgets[100]).toBeGreaterThan(18000);
  expect(budgets[100]).toBeLessThan(34000);
  expect(budgets[199]).toBeGreaterThan(50000);
});
