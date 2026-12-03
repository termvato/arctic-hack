import { expect, test } from "vitest";
import crypto from "node:crypto";
import { saleFromEvent, verifySignature } from "@/creem";

test("signature check", () => {
  const body = '{"a":1}';
  const sig = crypto.createHmac("sha256", "s3cret").update(body).digest("hex");
  expect(verifySignature(body, sig, "s3cret")).toBe(true);
  expect(verifySignature(body, sig, "other")).toBe(false);
  expect(verifySignature(body, null, "s3cret")).toBe(false);
});

test("checkout.completed -> sale", () => {
  const got = saleFromEvent({ eventType: "checkout.completed", object: { id: "ch_1", product: { id: "prod_1", external_id: "v-0-1", price: 900 }, order: { id: "ord_1", amount: 900 }, metadata: { buyer: "agent" } } });
  expect(got?.product_id).toBe("prod_1");
  expect(got?.external_id).toBe("v-0-1");
  expect(got?.sale).toMatchObject({ id: "ord_1", source: "agent", amount_cents: 900 });
  expect(saleFromEvent({ eventType: "subscription.paid", object: {} })).toBeNull();
});
