# Rubric map: what we say and show for each criterion (5 × 20 points)

Source: our prep notes (`arctic-express-hack/FINAL_PLAN.md`, "Rubric map (5×20)"): Tech, Integration, Business, Creativity, Demo.
The exact wording on the judges' sheet was not re-checked today. Traction gets no points; the business criterion asks whether the pricing makes sense.

| Criterion (20) | The sentence to say | What is on screen | Evidence | Gap today |
|---|---|---|---|---|
| **Tech** | "It's a sim-to-real loop from robotics. 200 simulated markets, each with different buyer behaviour: that's domain randomisation. Real sales kill the simulated markets that predicted wrong. On 1.6M real shop sessions our launch rule earns 63% of the best possible revenue against 32% for the usual rule." | Twin strip (200 dots, the dead ones red), "5.3 predicted → 5 real", the real-data chart under "Reasons · tests" | `src/world` (tempered SMC), `scripts/policy-test-rees46.py`, 63 tests | The words "domain randomisation" are not on screen. Fix: label the twin strip. |
| **Integration** | "Keenable is our world: it reads who buys and what they pay now, and its Time Machine makes the backtest honest, with 0 leaked pages. CREEM is our reality: every pilot is a real CREEM product, checkout, webhook and file delivery, and our dataset is listed on CREEM's agent marketplace." | Evidence links on buyer types, backtest card (ρ 0.53, 0 leaked), "Real sales · through the CREEM checkout", LIVE badge | `src/creem`, `src/needs`, `src/backtest`, live product prod_2nuHkdz5tRdztAtEPWomkA | Marketplace listing waits on CREEM's bug fix. Keenable is hard to see on the main screen. Fix: a "read from N web pages (Keenable)" line on the idea. |
| **Business** | "Founders pay before they build. Free: one idea in simulation. €49 a month: pilots on your own CREEM store. €2 per extra pilot run. We bill it through CREEM. The first buyers are the makers already selling on CREEM." | Nothing yet | Pricing from `research/deep_market.md`; comparable tools (Simile, Aaru) sell enterprise surveys of simulated people with no pilot; their prices are not public (one competitor estimates $100k+ a year, unverified) | **Biggest gap: pricing is in no pitch line and on no screen.** Fix: one pitch sentence and a pricing line in the README. |
| **Creativity** | "We took how robots learn, simulate with randomised physics, test on the real robot, correct the simulator, and applied it to selling. And our buyers are agents on four different models, paying through a real checkout." | Agent buyers card with the engine mix, buyer quotes | 4 engines, agent-shopper prompt, SO-101 as the product | Say it in one breath; don't explain SMC. |
| **Demo** | (no talking over it) Judge's idea → Plant → Send buyers → read one reason → Next generation. | The 3 clicks, about 60 s | Ran through the tunnel today; tree in 10 s, buyers in 40 s | Rehearsal with Vato not done yet. No backup recording. |

## Domain randomisation: what we already do, in robotics words
- **Randomised simulator:** 200 twins, each a market with its own price sensitivity, audience fit and base demand, drawn from a prior built from Keenable evidence (`samplePrior`).
- **Real rollouts:** pilot launches on CREEM.
- **Posterior narrowing (BayesSim-style):** tempered SMC reweights and resamples the twins on real sales; wrong twins die.
- **Residual / calibration layer:** agent buy rates rescaled to real-shopper level from 1.6M real sessions (`src/world/real.ts`).
- **Policy from the posterior:** Thompson draws over the twins decide what to pilot next (`pickLive`).
Not done: the persona-ensemble likelihood (each twin as a weighting over LLM personas), and a learned residual per product.

## Order of fixes (highest points per minute first)
1. Business: pricing sentence in the pitch and README.
2. Tech and Creativity: "domain randomisation" label on the twin strip, and the sim-to-real sentence in the pitch.
3. Integration: Keenable evidence count on the idea; marketplace listing when CREEM is ready.
4. Demo: rehearsal through the tunnel, then record a backup.
