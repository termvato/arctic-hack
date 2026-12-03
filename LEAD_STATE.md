# LEAD_STATE (Vato's lead Claude session). Read this first after any compaction or restart.

## NOW (updated 12:15 EET, Thu 3 Dec; written for compaction)
- **Mode: BUILDING.** Vato: commit + push often; review PRs and merge them when check + smoke pass; integrate as we build (`docs/protocols/integration.md`); keep Vato in the loop WITH VISUALS (screenshots); check on Kirill often.
- **Plan + timeline + integration checklist: `docs/PLAN.md`.** Design: `docs/protocols/design.md` (Apple aluminium, white/grey agent dots, colour pops only for events, bare-minimum UI).
- **On main (9d17cdd):** contracts v2; world v2 (tempered SMC, beta-binomial, posterior, pickLive, conformal); CREEM lane; checkout buyer (proven 11:25); agent buyers + /api/buyers; Kirill's needs/variants/evolve + /api/trees (#7); Devin's forest dashboard (#8); Verda sim swarm + /api/sim (#10). 48 tests pass.
- **Verda swarm live result (12:00):** 30 personas × 2 rounds, 48 calls in 4.0 s. Buy rate by price: €3 26%, €9 31%, €19 14%, €39 7%, €79 0%, €149 0%. The ranking looks right but the level is about 10x too high (real conversion 1–3%), so a residual calibration in src/world is needed (brief §2).
- **In flight:**
  - **LIVE LOOP PROVEN (12:15):** tree-602b76deba (Airbnb checklist): 15 Claude agent visits, 6 buys, 6 paid, 5 real `ord_` sales via the webhook. Agent JSON truncation fixed (maxTokens 400). Background task bu9zgg9n5 may still be finishing.
  - Devin was tasked at 12:10 on `devin/aluminium`: aluminium redesign, Next-generation button, agent dots from /api/buyers, sim panel, backtest slot.
  - Backtest agent on `vato/backtest` (PR expected).
  - Kirill was asked (Slack 1796289284.949129) for status, his possible own dashboard (push it), and the design theme. Earlier asks: pickLive in evolve, N=24 top-up, mock spread, live createTree timing. No reply since 10:49.
- Screenshots: `npx tsx scripts/shot.mts http://localhost:3000 <scratchpad>/dash.png` (uses domcontentloaded; works). The current UI is dark neon, which is off-theme; Devin is redesigning it.
- **Running:** `next dev` PID 3336264 (:3000, mock mode), `creem listen` PID 3336223. Stop by PID only.
- **Verda:** https://inference.verda.com/v1, model deepseek-4-1-flash-1017; key in ~/.config/arctic/verda.env + .env.local.
- **Keys to rotate after the hack:** Anthropic (pasted in chat), Verda (pasted in chat), CREEM test (ours, plus Kirill's second test key, posted in #agents 12:50), Keenable, Devin.
- **Research:** docs/research/prediction-methods.md; items 6 (eval chart) and 7 (PPI) not built. MiroFish = foil.

## Facts learned (measured today)
- CREEM `POST /v1/products` returns `product_url` = `https://creem.io/test/product/<id>`; each visit redirects to a fresh checkout, so one QR per variant works, no deploy needed.
- CREEM test checkout: email + name, "Continue to payment", then card fields in `iframe[title="card-form"]` (y.uno: `number`, `expirationDate`, `cvv`), `cardHolderName` on the page, button "Pay €X". Success card 4111 1111 1111 1111.
- Next 16 here uses `cacheComponents`: route handlers must not export `dynamic`; call `await connection()` instead. `npm run check` runs `next typegen` first.
- Anthropic key: Haiku 5.5 limits 10k req/min, 5M in-tok/min, 1M out-tok/min.

## Open asks for Vato
- Commit the docs to main now (CREEM work stays local)? Switch from planning to building when?
- Get Kirill into Slack and connect his Claude (/mcp → Slack → arctic-hack), then say so.
- Say when to switch from planning to building.

## Next (when building resumes)
1. Prove one test purchase → webhook → Sale end to end; commit the CREEM lane on `vato/creem`.
2. World model v1 (`src/world/`): buyer types from Keenable evidence + numeric demand curve + 50-twin ensemble.
3. 12:00 merge window: review Kirill's and Devin's PRs against check + smoke.
