// CREEM webhook -> Sale (test mode). Run locally with:
//   creem listen --forward-to http://localhost:3000/api/creem/webhook
import { NextResponse } from "next/server";
import { creemLane } from "@/creem";
import { update } from "@/db";
import fs from "node:fs";

export async function POST(req: Request) {
  const raw = await req.text();
  fs.mkdirSync("data", { recursive: true });
  fs.writeFileSync("data/last_webhook.json", raw); // debug: last raw event (data/ is git-ignored)
  let sale;
  try {
    sale = await creemLane.parseWebhook(raw, req.headers.get("creem-signature"));
  } catch (e) {
    return NextResponse.json({ ok: false, error: String(e) }, { status: 401 });
  }
  if (!sale) return NextResponse.json({ ok: true, ignored: true });
  let matched = false;
  update((s) => {
    const v = s.variants.find((x) => x.id === sale.variant_id || x.creem_product_id === sale.variant_id);
    if (!v) return;
    matched = true;
    if (!s.sales.some((x) => x.id === sale.id)) s.sales.push({ ...sale, variant_id: v.id });
  });
  return NextResponse.json({ ok: true, matched });
}
