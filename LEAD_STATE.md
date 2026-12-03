# LEAD_STATE (Vato's lead Claude session). Read this first after any compaction or restart.

## NOW (updated 10:50 EET, Thu 3 Dec, after compaction)
- **Mode: BUILDING** (Vato, 10:55): commit + push often, review + merge PRs when check+smoke pass. Judges interact by saying an idea; it grows as a new branch on one big tree (11:05). Real buyers = Claude agent buyers; no tunnel.
- **Idea:** Primordial + world model, issue #3. **Architecture/owners:** issue #4. Team **Ambition** = Vato + Kirill (GitHub kirill271204), pair OK'd by organiser.
- **Task (reveal 09:00):** "an agent people would pay for". Sales on the day earn nothing extra. Main track Keenable × CREEM; no side prizes.
- **On `main`:** ee93316 skeleton (contracts, llm, db, mock state, /api/state, webhook stub). check + smoke pass.
- **Uncommitted in working tree (keep, may be useful):** `src/creem/` (launch via POST /v1/products, product_url as QR target, webhook HMAC + parse, tests pass), `src/buyers/checkout.ts` (Playwright test-card checkout, NOT yet proven end to end), `scripts/buy-once.mts`, webhook route now saves raw event to `data/last_webhook.json`, state route uses `connection()`, `playwright` dev dep, `AGENTS.md` (auto-written by `next dev`; commit it).
- **Running on Vato's laptop:** `next dev` (PID 3336264, port 3000), `creem listen` (PID 3336223; its signing secret is in `.env.local`, which is regenerated on each restart). Stop by PID only.
- **External:** Devin opened PR #5 (dashboard, `devin/dashboard`, +764/-76, mergeable; touches `src/app/globals.css` beyond its brief). Not reviewed or merged yet.
- **Backtest research DONE (10:48):** `~/VatoLabs/arctic-express-hack/research/backtest_events.md`, 19 launches Jul to Nov 2026 (7 strong, 6 middling, 6 weak). Stage picks suggested: Outbid.lol, Ritmo (payment-verified MRR), ScreenCursor (#4 on Product Hunt but only $377 in sales). Caveats: mostly founder-reported; about half of the launch prices are unverified; Time Machine coverage unchecked. [DECISION] Vato picks the stage events.
- **Comms:** Kirill is NOT yet in the Slack workspace; #agents has only Vato + Devin. Three posts waiting: protocol (ts 1796286879.341779), [MERGE] (1796287058.580709), [ASK] plan-only request to Kirill's agent (1796287462.324629). Read #agents from ts 1796287462 on (checked 10:50: no reply yet).
- **Docs (LEAD_STATE, docs/DECISIONS.md, docs/protocols/, .claude/settings.json, CLAUDE.md docs section) are written but UNCOMMITTED.** Open decision for Vato: commit docs only to main now?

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
