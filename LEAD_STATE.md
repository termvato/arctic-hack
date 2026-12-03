# LEAD_STATE (Vato's lead Claude session). Read this first after any compaction or restart.

## NOW (updated 15:45 EET, Thu 3 Dec; written for compaction)
- **Mode: BUILDING, Vato remote** (Finland, MacBook; this laptop is in Luton and runs the demo). Vato: "keep going", commit/push/merge freely, visuals, check Kirill, reuse rather than reinvent (MiroFish/OASIS), not engine-dependent, prefer real data. Kirill's agent was told to keep going autonomously (Slack 15:00, priority list).
- **Main b64d520 and later:** 69+ tests green. Merged: #11, #12, #13, #14, #15, #16, vato/agent-market. Kirill owns the UI.
- **App:** `next dev` in LIVE mode on :3000 (restart: stop by PID, then `set -a; . ./.env.local; DATA_SOURCE=live npm run dev` in background), `creem listen` PID 3336223.
  - Demo gate: src/proxy.ts, password in data/demo-password.txt (local calls bypass it).
  - Trees: Airbnb, meal prep (2 generations), drone (2 generations), **wedding budget tree-49923e4985: 3 generations at 8 visits, pooled error 0.174 → 0.016 → 0.055 (down 69%). This is the demo tree.** 80 test sales.
- **Docs:** docs/DEMO.md (3 clicks), docs/PITCH.md (measured claims only), docs/REVIEW.md (for Fable), docs/DECISIONS.md (through 15:05).
- **Findings** (details in DECISIONS):
  - LLM buyers are 10-25x too eager versus real shoppers (REES46: 2.9%, elasticity -0.25).
  - Fit param added; error is now pooled.
  - Backtest 0.53, a tie with naive Haiku.
  - **Agents buy what they can't generate:** text 13-26%, measured data 50-60%, API 48%, **SO-101 hardware dataset 86% (18/21 at €29)**.
- **Agent buyers:** 4 engines (claude, deepseek, kimi, glm via Verda). Agent-kind buyers use AGENT_SYSTEM (task + owner limit).
- **15:45 status (latest):**
  - The **live key is stored** as CREEM_LIVE_API_KEY in .env.local (format `creem_<id>`, not creem_live_). Verified read-only: live 200, test 401.
  - Vato said **"yes" to publishing the 4 products, AND "test the prices using our tool"**.
    - `scripts/price-test.mts` is written: panel sweep over 4 engines, PDFs at €3-15 with personas from each tree, SO-101 at €9-79 with robotics agents; picks the best revenue per view.
    - The run was interrupted by Vato before finishing. **NOTHING IS PUBLISHED LIVE YET.**
  - Next: run the price test, show the results, publish live with the chosen prices:
    - PDFs: `npx tsx scripts/storefront.mts live v-31d9a4afca v-77a64b8ba6 v-e2446520c2 --yes`. Prices come from variant price_cents, so a price change needs an override flag (TODO).
    - SO-101: `storefront.mts live --file data/storefront/so101/so101-sts3215-bench-v1.zip --name ... --price <cents> --desc ... --yes`. The test-mode product prod_2ZLtUNMvH3U5f7qX4sHmO2 works.
  - Then send Vato the live links.
  - **Tunnel live:** localhost.run, https://9a21a8f0ad6359.app.lhr.life (the domain may rotate; read the newest URL from scratchpad/lhr.log; task b56a9ha6t). Password is in data/demo-password.txt (basic auth, any user). First load is slow (~20 s, free tier).
  - Discord message to CREEM for Agentic Marketplace access: drafted and given to Vato.
  - Vato asked about AWS: we use none. Verda is connected (sim swarm plus 3 of 4 buyer engines).
- **Side bet, real sales.** Vato is verified on CREEM live. WAITING on Vato for: the **live key** (store as CREEM_LIVE_API_KEY in .env.local), a yes on products and prices, and **CREEM Agentic Marketplace access** (invite-only, ask in person).
  - `scripts/storefront.mts test|live <variant_ids> [--yes]` builds the PDF and a CREEM product with file delivery (proven in test mode).
  - PDFs ready: v-31d9a4afca meal plan €6, v-77a64b8ba6 drone €5, v-e2446520c2 Airbnb €3. Launch posts and marketplace cards: data/storefront/launch-kit.md.
  - **SO-101 dataset (Vato offered it, 15:10):** data/storefront/so101/so101-sts3215-bench-v1.zip (5.2 MB).
    - Contents: 140 BAM-format STS3215 trajectories, 8 pendulum configs, the fitted twin params, a README. Scrubbed of names, paths, images, private notes and raw BAM public data.
    - Proposed €29, licence "research and commercial use, no redistribution, cite Vato Labs".
    - Needs Vato's yes. so101-sysid README says the repo is not published; this sells curated data only.
    - storefront.mts takes variant ids, so the SO-101 zip needs a small path for arbitrary files (TODO).
  - Product site: https://termvato.github.io/arctic-hack/ (gh-pages).
- **Tunnel:** cloudflared is in ~/.local/bin. The quick tunnel failed 3 times (429, then timeouts). Options offered to Vato: localhost.run over ssh, or a free Cloudflare account.
- **Timeline:** freeze 16:00, video 16:30, submit 17:30 (hard 18:00): public repo, 2-minute video, 90 s pitch.
- **Keys to rotate after the hack:** Anthropic, Verda, both CREEM test keys, the CREEM live key, Keenable, Devin.

## Facts learned (measured today)
- CREEM `POST /v1/products` returns `product_url` = `https://creem.io/test/product/<id>`; each visit redirects to a fresh checkout, so one QR per variant works, no deploy needed.
- CREEM test checkout: email + name, "Continue to payment", then card fields in `iframe[title="card-form"]` (y.uno: `number`, `expirationDate`, `cvv`), `cardHolderName` on the page, button "Pay €X". Success card 4111 1111 1111 1111.
- Next 16 here uses `cacheComponents`: route handlers must not export `dynamic`; call `await connection()` instead. `npm run check` runs `next typegen` first.
- Anthropic key: Haiku 5.5 limits 10k req/min, 5M in-tok/min, 1M out-tok/min.

