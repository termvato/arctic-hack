// Side bet (Vato, 14:00): sell a few of Primordial's best products for real. Separate from the engine on purpose:
// src/creem stays test-only. This script writes a finished product (Markdown -> PDF), uploads the PDF to CREEM as a
// product file (CREEM's File Downloads add-on delivers it to the buyer) and creates a one-time product.
// Usage:
//   npx tsx scripts/storefront.mts test <variant_id>...         # test store (CREEM_API_KEY, creem_test_)
//   npx tsx scripts/storefront.mts live <variant_id>... --yes   # live store (CREEM_LIVE_API_KEY), real money
//     [--prices <variant_id>=<cents>,...]                      # override prices (e.g. from scripts/price-test.mts)
//   npx tsx scripts/storefront.mts test|live --file <path> --name "<name>" --price <cents> --desc "<text>" [--yes]  # any file (e.g. a dataset zip)
// Agent buyers never run against live products.
import crypto from "node:crypto";
import fs from "node:fs";
import { chromium } from "playwright";
import { load } from "../src/db";
import { complete } from "../src/llm";

const [env, ...rest] = process.argv.slice(2);
const ids = rest.filter((x, i) => !x.startsWith("--") && !(i > 0 && ["--file", "--name", "--price", "--desc", "--prices"].includes(rest[i - 1])));
if (env !== "test" && env !== "live") throw new Error("first arg: test | live");
if (env === "live" && !rest.includes("--yes")) throw new Error("live publishes real products for real money: add --yes");
const key = env === "live" ? process.env.CREEM_LIVE_API_KEY ?? "" : process.env.CREEM_API_KEY ?? "";
// Live keys look like creem_<id> (no "live" in them); test keys are creem_test_<id>.
const keyOk = env === "live" ? key.startsWith("creem_") && !key.startsWith("creem_test_") : key.startsWith("creem_test_");
if (!keyOk) throw new Error(`missing or wrong ${env} key`);
const BASE = env === "live" ? "https://api.creem.io/v1" : "https://test-api.creem.io/v1";

async function api<T>(path: string, body: unknown): Promise<T> {
  const res = await fetch(`${BASE}${path}`, { method: "POST", headers: { "x-api-key": key, "content-type": "application/json" }, body: JSON.stringify(body) });
  const text = await res.text();
  if (!res.ok) throw new Error(`creem ${path} ${res.status}: ${text.slice(0, 300)}`); // response only; the key is never echoed
  return JSON.parse(text) as T;
}

const SYSTEM = `You write small, genuinely useful paid digital products. Practical, specific, skimmable, no filler, no hype.
Markdown only: a title, a one-line "who this is for", then the content (checklists use "- [ ]" items, plans use tables).
Aim for 2 printed pages. End with a short "Notes" section with any safety or legal caveats that apply (e.g. local drone
rules, nutrition is general guidance and not medical advice). Never invent statistics or cite sources you are not sure of.`;

const arg = (k: string) => { const i = rest.indexOf(k); return i >= 0 ? rest[i + 1] : undefined; };
const filePath = arg("--file");
const priceOf = Object.fromEntries((arg("--prices") ?? "").split(",").filter(Boolean).map((p) => { const [id, c] = p.split("="); return [id, Number(c)]; }));

async function uploadAndCreate(buf: Buffer, fileName: string, contentType: string, name: string, desc: string, price: number, metadata: Record<string, string>) {
  const up = await api<{ id: string; upload_url: string; upload_fields: Record<string, string> }>("/files", {
    purpose: "product_file", filename: fileName, content_type: contentType, size: buf.length, sha256: crypto.createHash("sha256").update(buf).digest("base64") });
  const form = new FormData();
  for (const [k, val] of Object.entries(up.upload_fields)) form.append(k, val);
  form.append("file", new Blob([new Uint8Array(buf)], { type: contentType }), fileName);
  const put = await fetch(up.upload_url, { method: "POST", body: form });
  if (!put.ok) throw new Error(`upload ${put.status}: ${(await put.text()).slice(0, 200)}`);
  await api(`/files/${up.id}/confirm`, {});
  return api<{ id: string; product_url?: string }>("/products", {
    name: name.slice(0, 120), description: desc.slice(0, 500), price, currency: "EUR", billing_type: "onetime", tax_mode: "inclusive",
    tax_category: contentType === "application/pdf" ? "ebooks" : "digital-goods-service",
    features: [{ type: "file", description: "Your download", file: { files: [{ id: up.id }] } }], metadata });
}

if (filePath) {
  const name = arg("--name"), price = Number(arg("--price")), desc = arg("--desc") ?? "";
  if (!name || !price) throw new Error("--file needs --name and --price (cents)");
  const buf = fs.readFileSync(filePath);
  const ct = filePath.endsWith(".zip") ? "application/zip" : filePath.endsWith(".pdf") ? "application/pdf" : "application/octet-stream";
  const prod = await uploadAndCreate(buf, filePath.split("/").pop()!, ct, name, desc, price, { source: "storefront-file" });
  fs.mkdirSync(`data/storefront/${env}`, { recursive: true });
  fs.appendFileSync(`data/storefront/${env}/files.jsonl`, JSON.stringify({ product_id: prod.id, url: prod.product_url, name, price, file: filePath }) + "\n");
  console.log(`${env} ${prod.id} €${price / 100} ${name} -> ${prod.product_url}`);
  process.exit(0);
}

const s = load();
const dir = `data/storefront/${env}`;
fs.mkdirSync(dir, { recursive: true });
const browser = await chromium.launch();
const out: { variant_id: string; product_id: string; url: string; price_cents: number; title: string }[] = [];
for (const id of ids) {
  const v = s.variants.find((x) => x.id === id);
  if (!v) throw new Error(`no variant ${id}`);
  const price = priceOf[id] ?? v.price_cents;
  // 1. The product itself: rewrite the draft into a finished product (Sonnet), cached on disk so test and live match.
  const mdPath = `${dir}/../${id}.md`;
  if (!fs.existsSync(mdPath)) {
    const md = await complete({ model: "smart", maxTokens: 6000, system: SYSTEM, tag: "storefront",
      prompt: `Product: ${v.title}\nFor: ${v.audience}\nPitch: ${v.pitch}\nPrice: €${v.price_cents / 100}\n\nDraft to improve and complete:\n${v.content_md ?? ""}` });
    fs.writeFileSync(mdPath, md.trim() + "\n");
  }
  const md = fs.readFileSync(mdPath, "utf8");
  // 2. PDF via Chromium print (minimal Markdown -> HTML: headings, checklists, bullets, tables, bold).
  const esc = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/\*\*(.+?)\*\*/g, "<b>$1</b>");
  const lines = md.split("\n");
  let html = "", inTable = false;
  for (const l of lines) {
    if (/^\|/.test(l)) {
      if (/^\|\s*-/.test(l)) continue;
      if (!inTable) { html += "<table>"; inTable = true; }
      html += "<tr>" + l.split("|").slice(1, -1).map((c) => `<td>${esc(c.trim())}</td>`).join("") + "</tr>";
      continue;
    }
    if (inTable) { html += "</table>"; inTable = false; }
    const h = l.match(/^(#{1,3})\s+(.*)/);
    if (h) html += `<h${h[1].length}>${esc(h[2])}</h${h[1].length}>`;
    else if (/^\s*- \[ \]/.test(l)) html += `<p class="cb">☐ ${esc(l.replace(/^\s*- \[ \]\s*/, ""))}</p>`;
    else if (/^\s*[-*] /.test(l)) html += `<p class="li">• ${esc(l.replace(/^\s*[-*] /, ""))}</p>`;
    else if (l.trim()) html += `<p>${esc(l)}</p>`;
  }
  if (inTable) html += "</table>";
  const page = await browser.newPage();
  await page.setContent(`<!doctype html><meta charset="utf-8"><style>
    body{font:11pt/1.45 -apple-system,"Helvetica Neue",Arial,sans-serif;color:#1d1d1f;margin:0}
    h1{font-size:20pt;margin:0 0 6pt} h2{font-size:13pt;margin:14pt 0 4pt} h3{font-size:11.5pt;margin:10pt 0 3pt}
    p{margin:3pt 0} .cb,.li{margin:2pt 0 2pt 8pt} table{border-collapse:collapse;width:100%;margin:6pt 0;font-size:9.5pt}
    td{border:0.5pt solid #c7c7cc;padding:3pt 5pt;vertical-align:top} footer{margin-top:18pt;color:#6e6e73;font-size:8pt}
    </style>${html}<footer>Primordial · termvato.github.io/arctic-hack</footer>`);
  const pdfPath = `${dir}/../${id}.pdf`;
  await page.pdf({ path: pdfPath, format: "A4", margin: { top: "16mm", bottom: "16mm", left: "16mm", right: "16mm" } });
  await page.close();
  const pdf = fs.readFileSync(pdfPath);
  const fileName = `${v.title.replace(/[^\w\- ]+/g, "").trim().slice(0, 60).replace(/\s+/g, "-")}.pdf`;
  // 3. Upload the PDF as a product file: create upload -> POST to the presigned form -> confirm.
  const up = await api<{ id: string; upload_url: string; upload_fields: Record<string, string> }>("/files", {
    purpose: "product_file", filename: fileName, content_type: "application/pdf", size: pdf.length, sha256: crypto.createHash("sha256").update(pdf).digest("base64") });
  const form = new FormData();
  for (const [k, val] of Object.entries(up.upload_fields)) form.append(k, val);
  form.append("file", new Blob([pdf], { type: "application/pdf" }), fileName);
  const put = await fetch(up.upload_url, { method: "POST", body: form });
  if (!put.ok) throw new Error(`upload ${put.status}: ${(await put.text()).slice(0, 200)}`);
  await api(`/files/${up.id}/confirm`, {});
  // 4. One-time product that delivers the file.
  const prod = await api<{ id: string; product_url?: string }>("/products", {
    name: v.title.slice(0, 120), description: `${v.pitch} For: ${v.audience}. Instant PDF download.`.slice(0, 500),
    price, currency: "EUR", billing_type: "onetime", tax_mode: "inclusive", tax_category: "ebooks",
    features: [{ type: "file", description: "Your PDF download", file: { files: [{ id: up.id }] } }],
    metadata: { primordial_variant_id: v.id, tree_id: v.tree_id } });
  out.push({ variant_id: v.id, product_id: prod.id, url: prod.product_url ?? "", price_cents: price, title: v.title });
  console.log(`${env} ${prod.id} €${price / 100} ${v.title} -> ${prod.product_url}`);
}
await browser.close();
fs.writeFileSync(`${dir}/products.json`, JSON.stringify(out, null, 1));
process.exit(0);
