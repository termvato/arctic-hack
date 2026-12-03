# LEAD_STATE (Vato's lead Claude session). Read this first after any compaction or restart.

## NOW (updated 11:55 EET, Thu 3 Dec)
- **Mode: BUILDING.** Vato: commit + push often; review PRs and merge them when check + smoke pass. Keep Vato in the loop with short updates.
- **Demo:** a judge says an idea, we type it in, and it grows as a new branch on one big tree (Devin's forest view). Real buyers are Claude agents paying through the CREEM test checkout. The simulated crowd runs on Verda.
- **On main (e298c61):** contracts v2, world v2 (tempered SMC, beta-binomial, posterior, pickLive, conformal), CREEM lane, checkout buyer (PROVEN end to end 11:25), agent buyers + /api/buyers, Kirill's needs/variants/evolve (#7), Devin's forest dashboard (#8). 43 tests pass. Mock loop works on the running app.
- **In flight:** live end-to-end run (`scripts/live-run.mts`). Agent building `src/sim-buyers` (Verda swarm + /api/sim) on `vato/sim-buyers`. Kirill: pickLive in evolve, N=24 top-up, mock spread, live createTree timing.
- **Verda:** hosted models at https://inference.verda.com/v1, key in ~/.config/arctic/verda.env + .env.local; model deepseek-4-1-flash-1017.
- **Running:** `next dev` PID 3336264 (:3000, mock mode), `creem listen` PID 3336223. Stop by PID only.
- **Keys to rotate after the hack:** Anthropic (pasted in chat), Verda (pasted in chat), CREEM test, Keenable, Devin.
- **Backtest:** 19 events in ~/VatoLabs/arctic-express-hack/research/backtest_events.md; `src/backtest/` not started (lead).
- **Research:** docs/research/prediction-methods.md. Items 6 (eval chart) and 7 (PPI) are not built yet. MiroFish is our foil: it simulates the crowd with no calibration against reality.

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
