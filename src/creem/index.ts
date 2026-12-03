// CREEM lane (Vato + lead): products for live variants, and webhook -> Sale. Test mode only.
import crypto from "node:crypto";
import type { CreemLane, Sale, Variant } from "@/contracts";
import { mode } from "@/db";

const BASE = "https://test-api.creem.io/v1"; // test mode only, never the live API
const UA = "primordial-hack/0.1";

async function creem<T>(path: string, body?: unknown): Promise<T> {
  const key = process.env.CREEM_API_KEY;
  if (!key) throw new Error("CREEM_API_KEY missing");
  if (!key.startsWith("creem_test_")) throw new Error("refusing a non-test CREEM key");
  const res = await fetch(BASE + path, {
    method: body ? "POST" : "GET",
    headers: { "x-api-key": key, "content-type": "application/json", "user-agent": UA },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`CREEM ${path} ${res.status}: ${text.slice(0, 300)}`);
  return JSON.parse(text) as T;
}

/** Verify `creem-signature`: hex HMAC-SHA256 of the raw body with the webhook secret. */
export function verifySignature(rawBody: string, signature: string | null, secret: string): boolean {
  if (!signature) return false;
  const expected = crypto.createHmac("sha256", secret).update(rawBody).digest("hex");
  const a = Buffer.from(expected), b = Buffer.from(signature);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

type WebhookEvent = {
  id?: string;
  eventType?: string;
  object?: {
    id?: string;
    product?: { id?: string; external_id?: string | null; price?: number } | string;
    order?: { id?: string; amount?: number; amount_paid?: number; product?: string };
    metadata?: Record<string, unknown> | null;
  };
};

/** Pull the product id, amount and buyer source out of a checkout.completed event. Exported for tests. */
export function saleFromEvent(ev: WebhookEvent): { product_id: string; external_id: string | null; sale: Omit<Sale, "variant_id"> } | null {
  if (ev.eventType !== "checkout.completed" || !ev.object) return null;
  const o = ev.object;
  const product = typeof o.product === "string" ? { id: o.product } : o.product ?? {};
  const product_id = product.id ?? o.order?.product;
  if (!product_id) return null;
  const amount = o.order?.amount_paid ?? o.order?.amount ?? product.price ?? 0;
  const source = o.metadata?.buyer === "agent" ? "agent" : "human";
  return {
    product_id,
    external_id: product.external_id ?? null,
    sale: { id: o.order?.id ?? o.id ?? ev.id ?? crypto.randomUUID(), source, amount_cents: amount, at: new Date().toISOString() },
  };
}

export const creemLane: CreemLane = {
  async launch(v: Variant) {
    if (mode() === "mock") {
      return { creem_product_id: `prod_mock_${v.id}`, checkout_url: `https://creem.io/test/product/prod_mock_${v.id}` };
    }
    const p = await creem<{ id: string; product_url: string }>("/products", {
      name: v.title.slice(0, 100),
      description: `${v.pitch}\n\nFor: ${v.audience}`.slice(0, 1000),
      price: v.price_cents,
      currency: "EUR",
      billing_type: "onetime",
      external_id: v.id, // upsert key: relaunching the same variant reuses the product
    });
    return { creem_product_id: p.id, checkout_url: p.product_url };
  },

  async parseWebhook(rawBody: string, signature: string | null) {
    const secret = process.env.CREEM_WEBHOOK_SECRET;
    if (secret && !verifySignature(rawBody, signature, secret)) throw new Error("bad creem-signature");
    const got = saleFromEvent(JSON.parse(rawBody) as WebhookEvent);
    if (!got) return null;
    // variant_id is resolved by the route from creem_product_id / external_id; leave the product id here.
    return { ...got.sale, variant_id: got.external_id ?? got.product_id };
  },
};

/** Create a checkout session for an agent buyer (metadata marks it as an agent sale). */
export async function agentCheckout(productId: string, requestId: string): Promise<string> {
  const c = await creem<{ checkout_url: string }>("/checkouts", {
    product_id: productId,
    request_id: requestId,
    metadata: { buyer: "agent" },
  });
  return c.checkout_url;
}
