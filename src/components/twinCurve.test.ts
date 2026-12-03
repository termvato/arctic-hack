import { describe, expect, it } from "vitest";
import type { BuyerType, Variant } from "@/contracts";
import { predict, rng, samplePrior } from "@/world";
import { fitTerms, predictAt } from "./twinCurve";

const bts: BuyerType[] = [
  { id: "b1", need_id: "n", label: "hobbyist robot builder", kind: "human", share: 0.6, wtp_median_cents: 2500, wtp_spread: 0.6, cares_about: ["price", "real data"], evidence_urls: [] },
  { id: "b2", need_id: "n", label: "lab procurement agent", kind: "agent", share: 0.4, wtp_median_cents: 9000, wtp_spread: 0.4, cares_about: [], evidence_urls: [] },
];
const v = (price_cents: number, product_type: Variant["product_type"]): Variant =>
  ({ id: "v", tree_id: "t", need_id: "n", parent_id: null, generation: 0, product_type, title: "Robot servo data pack for builders", pitch: "Real measured data at a fair price", price_cents, audience: "hobbyist builders", content_md: "", mutation: null, status: "live", creem_product_id: null, checkout_url: null }) as unknown as Variant;

describe("twinCurve", () => {
  it("matches the world model's predict for random twins, prices and product types", () => {
    const r = rng(7);
    for (let i = 0; i < 200; i++) {
      const params = samplePrior(r, i % 3 === 0 ? 2 : 1);
      const price = 300 + Math.floor(r() * 12000);
      const type = (["dataset", "guide", "tool", "checklist"] as const)[i % 4];
      const x = v(price, type);
      expect(predictAt(params, type, price, fitTerms(x, bts))).toBeCloseTo(predict(params, x, bts), 10);
    }
  });
});
