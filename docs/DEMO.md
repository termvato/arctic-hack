# DEMO: the walkthrough (90 s pitch, one live branch)

The demo laptop is the lead's laptop (`next dev` in **live** mode, `creem listen` running), driven by remote control.
Only 3 clicks happen live: **Start**, **Send buyers**, **Next generation**. Everything else is already on screen.

## Before (T-10 min)
1. `npx tsx scripts/demo-reset.mts`: keeps only trees with real CREEM test products (backs up the state first).
2. Start the app in live mode with `.env.local` loaded: `DATA_SOURCE=live npm run dev`. Start `creem listen --forward-to http://localhost:3000/api/creem/webhook`.
3. Seed history: one tree with 2 or more generations of agent sales (`scratchpad seed.sh <tree>`, or press Send buyers then Next generation twice). The error chart must already show a drop.
4. `npx tsx scripts/backtest.mts` (cached, 0.2 s) so the backtest panel is filled.
5. Open http://localhost:3000 full screen. Zoom so the forest labels are readable from 3 m.
6. Have a fallback idea ready in case the judge freezes: "a pre-flight checklist for first-time drone pilots".

## Script

| t | On screen | Say (short) |
|---|---|---|
| 0:00 | Forest with the seeded trees | "Every branch is a tiny online business. They're grown by an agent, sold on CREEM, and pruned by what buyers actually do." |
| 0:10 | Ask a judge for an idea; type it; **Start** | "Give us a product idea, one sentence." |
| 0:12 to 0:22 | A new branch grows: 24 variants, 5 light up as live with prices (about 10 s) | "Claude reads the web through Keenable, builds a model of who would buy, writes 24 versions, and the world model picks 5 to launch. They're real CREEM products now." |
| 0:25 | **Send buyers** | "Now buyers visit. Each one is a Claude agent with its own persona. It reads the page, decides, and if it buys, it pays through the real CREEM checkout with a test card." |
| 0:25 to 1:00 | Dots move to the 5 cards. Purchases arrive green (about 40 s). Read one reason aloud. | While waiting: point at the seeded tree. "This one has run two generations: twins that predicted wrong died (red), and the error dropped." |
| 1:00 | **Next generation** on the new branch | "Losers die, winners get children, and the market model updates." |
| 1:10 | Backtest panel | "Does the model know anything? We replayed 19 real launches from July to November with Keenable Time Machine, which shows only what was on the web before each launch, so there's no hindsight. It ranks them at 0.53, against 0.11 for price alone. Zero leaked pages." |
| 1:25 | Close | "Most simulators never meet reality. Ours gets corrected by money every generation." |

## If something fails
- Start takes more than 20 s: talk over it ("it's writing 24 products"). After 40 s, click the seeded tree and continue with that.
- No purchases arrive in 40 s: show the agent reasons panel (passes are data too) and go straight to Next generation on the seeded tree.
- App is down: the screenshots in the submission video.

## What is real (say it plainly if asked)
- CREEM products, checkouts, orders and webhooks: real, in CREEM **test mode** (test card, no money).
- Buyers: Claude agents, not humans. Each has a persona drawn from the buyer types. They don't see our model's numbers.
- Backtest outcomes: real launches (public sources), scored blind as of the launch day.
