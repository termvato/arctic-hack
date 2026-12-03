# LEAD_STATE (Vato's lead Claude session). Read this first after any compaction or restart.

## NOW (updated 14:45 EET, Thu 3 Dec; written for compaction)
- **Mode: BUILDING, Vato remote** (in Finland on the train with a MacBook; this laptop is in Luton and runs the demo). Vato: "keep going", commit/push/merge freely, visuals, check Kirill, never reinvent the wheel (reuse MiroFish/OASIS etc.), not engine-dependent.
- **Main 01912bc**, 69 tests green. All lanes merged: Kirill evolve-v2 (#11), fast-create 8 s (#14), audiences from buyer types (#15), dashboard design with motion (#16, Kirill owns UI since 12:55; Devin stood down); Devin aluminium (#13); backtest (#12).
- **App:** `next dev` in LIVE mode on :3000 (restart: stop by PID, then `set -a; . ./.env.local; DATA_SOURCE=live npm run dev`), `creem listen` PID 3336223. State reset: `npx tsx scripts/demo-reset.mts` (keeps real-CREEM trees, backs up first).
- **Demo script:** docs/DEMO.md (3 clicks: Start → Send buyers → Next generation). Backup video dropped (Vato).
- **Review pack for Fable:** docs/REVIEW.md (problem, business case, findings, assumptions, open problems). Keep it current.
- **Key findings today:** see DECISIONS 12:45 → 14:40. Short version:
  - LLM buyers: same price-curve shape as the model, 10-25x too eager versus real shoppers.
  - REES46 real data (data/rees46, scripts/rees46.py): conversion 2.9%, elasticity -0.25, kappa about 80. The kill rule would kill 79% of good real products.
  - Audience fit drives agent decisions; a learned `fit` param was added.
  - Backtest rho 0.53, which ties naive Haiku at 0.49; Time Machine evidence equals the prior.
  - World error is now pooled calibration.
- **Agent buyers:** 4 engines (claude, deepseek, kimi, glm via Verda), no budget in the prompt. `scripts/test-agents.mts` compares engines.
- **In flight:** background seeding of the wedding-budget tree (8 visits per variant, 3 generations), task bedy8hyal.
- **Side bet, real sales (Vato verified on CREEM live):**
  - `scripts/storefront.mts` (test|live; live needs CREEM_LIVE_API_KEY and --yes). 3 products are built and tested in test mode: v-31d9a4afca meal plan €6, v-77a64b8ba6 drone checklist €5, v-e2446520c2 Airbnb checklist €3. PDFs are in data/storefront.
  - WAITING for Vato: the live key, a yes on products and prices, and asking CREEM in person for Agentic Marketplace access (docs.creem.io/features/agentic-marketplace.md, invite-only).
  - Product site: https://termvato.github.io/arctic-hack/ (gh-pages branch).
- **Waiting on Vato:** an OK to download cloudflared (tunnel so he can drive the live app from the MacBook; src/proxy.ts basic auth via DEMO_PASSWORD is ready).
- **Keys to rotate after the hack:** Anthropic, Verda, both CREEM test keys, the CREEM live key (once given), Keenable, Devin.

## Facts learned (measured today)
- CREEM `POST /v1/products` returns `product_url` = `https://creem.io/test/product/<id>`; each visit redirects to a fresh checkout, so one QR per variant works, no deploy needed.
- CREEM test checkout: email + name, "Continue to payment", then card fields in `iframe[title="card-form"]` (y.uno: `number`, `expirationDate`, `cvv`), `cardHolderName` on the page, button "Pay €X". Success card 4111 1111 1111 1111.
- Next 16 here uses `cacheComponents`: route handlers must not export `dynamic`; call `await connection()` instead. `npm run check` runs `next typegen` first.
- Anthropic key: Haiku 5.5 limits 10k req/min, 5M in-tok/min, 1M out-tok/min.

