# Rubric map: what we say and show for each criterion (5 × 20 points)

Source: our prep notes (`arctic-express-hack/FINAL_PLAN.md`, "Rubric map (5×20)"): Tech, Integration, Business, Creativity, Demo.
The exact wording on the judges' sheet was not re-checked today. Traction gets no points; the business criterion asks whether the pricing makes sense.
Positioning: "No founder should launch on gut." Primordial is a world model for e-commerce in three verbs, Predict, Improve, Correct (docs/PITCH.md). Agent market: measured. Human market: modelled.

| Criterion (20) | The sentence to say | What is on screen | Evidence | Gap today |
|---|---|---|---|---|
| **Tech** | "The market twin is our world model: 200 candidate demand curves corrected by every order. In hardware terms it's the forward model, the CREEM pilot is hardware-in-the-loop, and fitting the curves to orders is system identification. On recorded shop data our launch rule earned $1,222 against $1,026 for an A/B test tuned in hindsight, same 2,000 visits." | Market twin grid (200 dots, the dead ones red), the "N predicted, M actual" line, the race chart and table in **Results** | `src/world` (tempered SMC), `pickLive` in `src/world/index.ts`, `scripts/policy-test-fast.py` (3,000 trials, docs/LAUNCH_RULE.md). Caveats to keep with the claim: it is Thompson sampling with posterior sharpening and a pooled prior, a standard method, not our invention; the sharpening constant was tuned on cosmetics Oct only, Nov is a clean hold-out, the second shop is not fully blind; visits are simulated at recorded purchase rates (REES46); the live app's rule is close to but not identical to the tested rule (it keeps 2-5 versions live, at least one visit each, rounds of 16-20 visits) | "World model" is not on screen; the app says "market twin". Say the one sentence over the grid. |
| **Integration** | "CREEM is how the world model meets reality: every pilot is a real CREEM product with a checkout page, test-mode orders and webhooks, and our dataset is on sale on CREEM's live store. Keenable reads who buys and what they pay now, and its Time Machine makes the backtest honest, with 0 leaked pages." (Add "and on CREEM's agent marketplace" only once it is listed.) | Evidence links on buyer types, backtest card (ρ 0.53, 0 leaked), orders "through the CREEM checkout", LIVE badge | `src/creem`, `src/needs`, `src/backtest`, live product prod_2nuHkdz5tRdztAtEPWomkA | Marketplace listing waits on CREEM's bug fix. Keenable is hard to see on the main screen. Fix: a "read from N web pages (Keenable)" line on the idea. |
| **Business** | "No founder should launch on gut. Today you guess, or burn weeks of traffic on A/B tests. Our first customer is us: agents bought our robot data about as often at €79 as at €9, seven times the revenue per agent visit (€55.30 against €7.71). It's on CREEM at €49, no sales yet. We haven't decided what we charge." | The robot data pack on CREEM, the SO-101 price sweep (panel B of the agent-tests figure in the **Agent buyers** sheet) | Rails: ACP, AP2, Mastercard Agent Pay, Visa Trusted Agent Protocol, CREEM's agent marketplace (docs/RESEARCH.md B). SO-101 sweep: `scripts/price-test.mts`, docs/DECISIONS.md 13:30 EET (buy decisions, no checkout) | No pricing for Primordial itself: not decided. Do not invent a plan. Peak price for the SO-101 data not found yet (TODO in docs/PITCH.md). |
| **Creativity** | "One world model, two kinds of buyer. For agents we don't ask one LLM to imagine buyers: agents on four different models pay through a real checkout, and that's measured. For people the same model is calibrated to recorded purchases, and that's modelled. Predict, improve, correct: versions are bred between generations by evolutionary search." | Agent buyers card with the model mix, buyer quotes, the "real shoppers: about N in 1,000" line on the **Agent buyers** tile | 4 models (Claude, DeepSeek, Kimi, GLM), `src/world/real.ts` (2.86%, REES46), SO-101 as the product | Say it in one breath; don't explain SMC. |
| **Demo** | (no talking over it) "Give us something to sell." → Plant → agent buyers shop → read one reason → **Launch this** card. | The plant click and the autopilot, about 60 s | Ran through the tunnel today; tree in 10 s, buyers in 40 s | Rehearsal with Vato not done yet. No backup recording. |

## The world model, in hardware words
- **Forward model:** the market twin, 200 candidate demand curves, each with its own price sensitivity, audience fit and base demand, drawn from a prior built from Keenable evidence (`samplePrior`).
- **Hardware-in-the-loop pilot:** CREEM products and checkout pages in test mode, visited by agent buyers on four models; an order counts when CREEM's webhook arrives.
- **System identification:** tempered SMC reweights and resamples the curves on test-mode orders; wrong curves die.
- **Calibration to people:** agent buy rates rescaled to the real-shopper level from 1.6M recorded sessions (`src/world/real.ts`). Modelled, never measured.
- **Controller:** Thompson draws over the curves decide what to pilot next (`pickLive`); evolutionary search breeds the next versions (`src/evolve`).
Not done: per-model curves in the market twin, and a learned residual per product.

## Order of fixes (highest points per minute first)
1. Business: say plainly that our own pricing is not decided; use the SO-101 case as the customer story.
2. Tech and Creativity: the world-model sentence over the market twin grid, and the measured/modelled split.
3. Integration: Keenable evidence count on the idea; marketplace listing when CREEM is ready.
4. Demo: rehearsal through the tunnel, then record a backup.

Revenue multiples against random stay withdrawn (docs/JUDGE_REVIEWS.md). See "Do not claim" in docs/PITCH.md.
