# DEMO: the live walkthrough (about 60 s on stage)

The 90 s pitch (docs/pitch/PITCH.md) has 10 s for the live hand-off: plant, then read one buyer's reason. Run the full walk below when there is time, or during questions.
Opening and closing line: "No founder should launch on gut." The demo shows the three verbs live (Predict, Improve, Correct) and both sides of the world model: the agent market, **measured** (agent buyers, CREEM test-mode orders), and the human market, **modelled** (the challenge and the backtest, on recorded purchases).

Written from the code on `main` (`src/components/Dashboard.tsx`, `Decision.tsx`, `Challenge.tsx`, `src/app/api`), not from the old walkthrough.
The demo laptop is the lead's laptop, in **live** mode, with `creem listen` running.

## How it runs now

A judge says something to sell. We type it and press **Plant**. That is the last button we press.

1. **Plant** (`POST /api/trees`). The app reads the idea, models who would buy, writes 24 versions, and the market twin picks 2 to 5 of them to put on sale as CREEM test products. The overlay narrates the steps. A measured live run took about 10 s.
2. **Autopilot starts by itself** about 1 s after the new branch appears, in live mode only. The idea card shows "Autopilot · round 1 of up to 4 · agent buyers are shopping".
3. **Agent buyers visit** (`POST /api/buyers`). Each product on sale gets 4 visits. The models rotate between Claude, DeepSeek, Kimi and GLM (the last three through Verda). Each buyer reads the page, decides, and says why. A buyer that decides to buy goes through the CREEM test checkout with the test card. The order counts only when CREEM's webhook arrives (`/api/creem/webhook`).
4. **A new generation is bred** (`POST /api/trees/:id/generation`). The market twin holds 200 candidate demand curves. The curves that predicted the orders wrong are dropped. Clearly worse versions die. The best 2 get 2 children each, and the next shelf goes on sale. The idea card shows "evolving: losers out, winners breed".
5. **It stops by itself.** After at least 2 rounds, it stops when the leading version is ahead in 90% of draws, or after 4 rounds at the most. The card title changes to "Launch this · autopilot finished" with a green ring.

Timing: the autopilot needs at least 2 rounds of buyers and 1 generation before it can stop, so it usually runs longer than our 60 s. That is fine. We go to the challenge while it runs and come back to the card at the end. Rehearse once and write the real times into the table below.

## Script

| t | Point at | Say |
|---|---|---|
| 0:00 | The idea box in the header | "Give me something to sell, in one sentence." |
| 0:05 | Type the idea, press **Plant**. The overlay narrates. | "That is the last button we press. Predict: it writes 24 versions and predicts how each sells. The best bets go on sale as CREEM test products." |
| 0:12 | **How it works** strip under the ticker. The step that glows is the step running now. | "This strip is the loop, live: the glowing step is what it is doing right now." |
| 0:15 | **Pilot buyers · one dot per visit** | "This is the agent market, measured. Each dot is one agent buyer visiting a product: green chose to buy, grey passed, and they run on four different models." |
| 0:25 | **One buyer's reason**: the quote under the dots, or "What buyers said" under Evolution. Read it aloud. | "Every buyer says why. This one said: ..." |
| 0:35 | The **market twin** grid (200 dots), after "evolving" shows on the idea card | "This is the market twin, our world model: 200 candidate demand curves, and the ones that predicted the test-mode orders wrong turn red and drop out. Correct, then improve: the losers die and the winners breed." |
| 0:45 | **Launch this** card (titled "Leading so far" while it runs) | "This is the answer: which version, at what price, and how sure, and it stops by itself once one version is ahead in 9 of 10 draws." |
| 0:50 | Press **Can you beat it?** in the header. The judge picks a price for a real product and runs it. | "Now the human market, modelled. Pick the price you would charge for a real product, and we run the same simulated visits at recorded conversion rates for your price and for Primordial." |
| 1:00 | Read the amounts on screen. Close the sheet and show the **Launch this** card. | If Primordial is ahead: "Primordial earned more." If the judge is ahead: "Good instinct." |
| 1:05 | **Backtest** tile | "And on 19 real launches, replayed blind with Keenable's Time Machine, our first guess ranks them at 0.53 against 0.11 for price alone. A plain LLM gets 0.49, so on the first guess we tie." Then hand back to the pitch. |

On the challenge result, read the amounts, not any "×" multiple.

## If something fails

**Planting takes more than 20 s, or shows an error.** A model provider or Keenable is slow or down. Talk over it: "it is writing 24 versions". After 40 s, open **Evolution → All ideas**, click the seeded tree, and point at its cards instead.

**One buyer model fails.** Nothing to do. A failed DeepSeek, Kimi or GLM call is retried on Claude, and a call that still fails is dropped, not counted as a pass. Without `VERDA_API_KEY` all buyers are Claude, so do not say "four different models".

**Claude fails.** No buyer decisions arrive and the dots stay empty. Switch to the seeded tree. If planting fails too, switch to mock mode (below).

**CREEM fails.**
1. A product that fails to launch stays off the shelf. "On sale now" shows fewer products, or 0.
2. A failed checkout means no order. The dot is still green, because the agent chose to buy.
3. If `creem listen` is down, orders never arrive: green dots, but the "sold" counts do not rise. Restart `creem listen`.
4. If CREEM is down for good, switch to mock mode.

**The network is down.** Switch to mock mode:
1. Stop the live dev server by its PID (not `pkill -f "next dev"`, which kills the shell too).
2. Run `STATE_FILE=data/state.mock.json DATA_SOURCE=mock npm run dev`. `STATE_FILE` keeps mock trees out of the live `data/state.json`. Plain `DATA_SOURCE=mock npm run dev` also works, and `scripts/demo-reset.mts` removes the mock trees afterwards.
3. In mock mode the header badge says MOCK. It runs offline, free and the same every time.
4. Mock mode differs from live: the autopilot does not start by itself, so press **Run on autopilot**. There are no agent buyers, so the dots stay empty. Orders are simulated when a generation runs. The market grid and the **Launch this** card still fill.
5. The challenge, **Results** and the race chart need no network. The backtest tile shows the offline fixture.
6. Say it plainly: "The network is down, so this is our offline mode. No agent buyers here."

**The app is down.** Play the submission video (docs/pitch/VIDEO.md).

## Pre-stage checklist (T minus 10 min)

1. `.env.local` has `ANTHROPIC_API_KEY`, `KEENABLE_API_KEY`, `CREEM_API_KEY` (test), `CREEM_WEBHOOK_SECRET` and `VERDA_API_KEY`. Set `DEMO_PASSWORD` if the app goes through a tunnel.
2. `npx tsx scripts/demo-reset.mts` keeps only trees with real CREEM test products, and backs up the state first.
3. `DATA_SOURCE=live npm run dev`. The header badge says LIVE. Note the PID.
4. `creem listen --forward-to http://localhost:3000/api/creem/webhook`.
5. A seeded tree that has already finished on autopilot, as the backup. It should read "Launch this · autopilot finished".
6. `npx tsx scripts/backtest.mts` writes `data/backtest.json`. Without it the backtest tile shows the offline fixture.
7. Open **Can you beat it?** and **How it works** once to check they load. It resets each time the sheet opens.
8. Second terminal ready with the mock command above.
9. Browser full screen at http://localhost:3000. Zoom so the tiles read from 3 m.
10. A fallback, in case the judge freezes: "a pre-flight checklist for first-time drone pilots".
11. One full rehearsal with Vato. Write the real times into the script.

## What is real (say it plainly if asked)

1. Buyers are agent buyers on four different models, not humans. They do not see our model's numbers. Agent results are measured; human results are modelled. Agent buy rates are not human demand.
2. CREEM products, checkouts, orders and webhooks are real, in CREEM **test mode**: test-mode orders, a test card, no money.
3. The challenge and the launch-rule test use recorded purchases from real shops, with simulated visits at each product's real conversion rate.
4. No human has paid yet, and no real-money sales yet.
