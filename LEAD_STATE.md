# LEAD_STATE (Vato's lead Claude session). Read this first after any compaction or restart.

## NOW (updated 13:30 EET real clock, Thu 3 Dec). Plan: docs/PLAN.md "Plan to submission". Log: docs/DECISIONS.md.
- **Mode: BUILDING, Vato remote** (Finland, MacBook; this laptop in Luton runs the demo). His standing orders: keep going, commit/push/merge freely, keep him updated with visuals, check Kirill, stay on track, write plans and docs.
- **Main:** after d70483a + cap fix; 73 tests green. All Kirill PRs through #21 merged. Kirill owns the UI; his next jobs were posted in #agents 13:15.
- **App:** `next dev` LIVE mode on :3000 (task bjvgw96n2), `creem listen` (task bn7p4rp4u), tunnel Cloudflare quick tunnel (task btnvja772; URL in scratchpad/cf.log, https://brighton-till-lane-tel.trycloudflare.com at 13:50; localhost.run was throttled to 60 s/min and dropped); password in data/demo-password.txt.
- **Story for submission:** the SO-101 dataset is the first use case ("we didn't know what to charge, the tool tested it").
  - Pricing tree: **tree-eb5c3e8275**, run in background (task bm0dprv32, log scratchpad/so101-tree.log): 3 buyer rounds at 8 visits, 2 generations, no checkout cap.
  - Then publish live: `npx tsx scripts/storefront.mts live --file data/storefront/so101/so101-sts3215-bench-v1.zip --name "SO-101 / STS3215 real servo dataset + fitted arm twin" --price <cents from the tree> --desc "..." --yes`. **Vato approved (13:20).** The zip is 5.2 MB (34 MB unpacked) and includes QA_REPORT.md.
  - Panel price test: 86% buy at €9, €19, €49; 70% at €29, €79.
- **Live on CREEM (real money):** meal plan €9 prod_3twmXNLFim6Ve2pxmAcdTk, drone checklist €7 prod_4A6m6iM1wDrPz3Qb7qws1F, first listing €9 prod_6EtBb3Mo3HwwBZW8Du9g4. Vato posts the links. 0 real sales so far (not checked since publish).
- **Known problems:**
  - Wedding tree tree-49923e4985 was seeded under the 12-checkout cap: its "down 69%" is not usable. Remove at demo reset.
  - Hero headline shows percent change from a tiny base ("↑413%"). Fix: main number "predicted X, got Y".
  - The model under-predicts children of winners (drone tree: predicted 13%, got 45%).
- **Next:** see the table in docs/PLAN.md. Freeze 16:00, video 16:30, submit 17:30 (hard 18:00), all EET.
- **Waiting on Vato:** post the 3 product links; CREEM marketplace access (he asked CREEM at about 13:15).
- **Rotate after the hack:** Anthropic, Verda, both CREEM test keys, the CREEM live key (pasted in chat), Keenable, Devin.

## Facts learned (measured today)
- CREEM `POST /v1/products` returns `product_url` = `https://creem.io/test/product/<id>`; each visit redirects to a fresh checkout, so one QR per variant works, no deploy needed.
- CREEM test checkout: email + name, "Continue to payment", then card fields in `iframe[title="card-form"]` (y.uno: `number`, `expirationDate`, `cvv`), `cardHolderName` on the page, button "Pay €X". Success card 4111 1111 1111 1111.
- Next 16 here uses `cacheComponents`: route handlers must not export `dynamic`; call `await connection()` instead. `npm run check` runs `next typegen` first.
- Anthropic key: Haiku 5.5 limits 10k req/min, 5M in-tok/min, 1M out-tok/min.

