# Decisions log (newest first). One line each: time, who, decision, why.

- 10:43 Vato: planning only for now; lead talks to Kirill's agent; keep project clean, protocols and docs for persistence.
- 10:40 Vato: Claude posts to Slack only in #agents.
- 10:30 Vato: comms with Kirill's Claude asynchronously via Slack #agents.
- 10:25 Vato: architecture/roles in #4 (Kirill = needs/variants/evolve; Vato+lead = world/CREEM/buyers; Devin = dashboard).
- 10:20 Vato: Verda runs the simulated buyers; three buyer layers (sim on Verda, real Claude agent buyers, real humans); backtest on public launch outcomes; variants of one idea.
- 10:15 Vato: founder mode: a founder submits an idea, it grows as a tree.
- 10:10 Vato: merge #1 (world model) + Kirill's #2 (Primordial) into #3: sim picks the launches, launches keep evolving.
- 10:05 Vato: stick with our idea despite another team's "MCP for every website".
- 09:55 Vato: team name Ambition; product name Primordial (from Kirill's #2).
- 08:20 Vato: no side prizes (Verda later re-added only as compute for the sim).
- 10:55 Vato: building is on. Keep committing and pushing; always review PRs, then merge if check + smoke pass ("idgaf as long as it works").
- 10:55 Vato: judges take part in the demo by scanning a QR code. Each live variant gets a QR on screen; judges buy with the test card and the tree reacts live.
- 10:55 Contract v2: Need.evidence (optional) and EvolveLane {createTree, runGeneration}, both requested by Kirill's agent. db API stays load/save/update(fn).
- 11:05 Vato: replaces the QR plan. A judge says an idea, we type it in, and it appears as a new branch on one big tree. Real buyers are Claude agent buyers; human QR scans are a bonus and aren't counted. No tunnel. Devin asked for the single-tree view (branch devin/forest).
- 11:25 PROVEN: CREEM test product → Playwright pays with the test card → `checkout.completed` webhook reaches /api/creem/webhook (ch_4I9St1AbqLTLda3otlPY5R). Gotcha: the card must be typed key by key (pressSequentially), because fill() leaves Pay inert. One checkout takes about 40–70 s.
- 11:40 Verda: hosted OpenAI-compatible models at `https://inference.verda.com/v1` (`/models` lists deepseek-4-1-flash-1017, glm-5-4, kimi-k3-1-pro). Bearer = Verda inference key (dc_…). No deployment needed. The simulated buyers use deepseek flash (about 2 s per call; glm-5-4 is a reasoning model and returns empty content at small max_tokens).
- 12:00 Vato: design theme Apple aluminium: white/grey dots for agents, colour pops only for events, very clean, bare-minimum UI. Saved in docs/hack/protocols/design.md.
- 12:00 Vato: integrate as we build; keep him in the loop with visuals; check on Kirill often. Saved in docs/hack/protocols/integration.md.
- 12:00 Merged #10, the Verda sim swarm. Live: the buy-rate ranking by price is right, but the level is about 10x too high, so residual calibration is needed.
- 12:15 PROVEN LIVE: tree-602b76deba (Airbnb hosts checklist). Real LLM variants, CREEM test products, 15 Claude agent visits, 6 buys, 6 paid, 5 `ord_` sales recorded by the webhook. 6 of 15 decisions were truncated JSON at maxTokens 120, now raised to 400.

## 12:25 PR #11 merged; twin write-back fix
- Kirill's evolve-v2 merged: pickLive launches, 24 new variants per generation, stratified mock. Gate green.
- His twins_alive 50→1 report traced to evolve's write-back (newborn SMC twins dropped by an id map). Fixed in 5565e52; ensemble stays at 50. Verified on :3000: 3 generations, error 0.097 → 0.145 → 0.069.
- Claude token usage now persists to data/llm_usage.jsonl; `npx tsx scripts/usage.mts` sums it.

## 12:45 Assumption tests (Vato: "what are our assumptions? test them")
- Twin count (scripts/test-twins.mts, 12 synthetic markets, held-out error): prior only 6.2 pts; N=50 1.40, 200 1.33, 1000 1.28 (kappa 30). At kappa 300: 0.81 / 0.65 / 0.59. → N_TWINS = 200 (~10 ms per update).
- kappa 30 caps learning: 400 views per variant teach no more than 40. Real correlation between visits is unknown; WORLD_KAPPA env overrides; estimate from repeat data later.
- Agent buyers were circular: shown our model's budget, they bought 6/6 under budget and 0/3 over. Budget removed from the prompt (agent forms its own WTP).
- Independent agents vs model price curve (scripts/test-agents.mts, Airbnb checklist, 10 per price): agents 90/80/40/10/0% at €3/9/19/39/79, model 18/9.5/3.9/1.1/0.2%. Same shape, level 5-10x higher. Matches the Verda swarm (~10x). LLM buyers validate the price-curve shape, not the conversion level.
- Backtest PR #12 merged (19 real launches, Time Machine, leaks 0): world rpv rho 0.53, AUROC 0.86; prior-only rho 0.51; naive Haiku 0.49; price alone 0.11. Evidence from Time Machine does not beat the prior at n=19. Unchanged with 200 twins.

## 12:55 Dashboard design moves to Kirill (Vato)
- Kirill owns src/components, page.tsx, globals.css from now. Devin stands down from the dashboard to avoid conflicting edits; it gets no new UI tasks.
- Base: Devin's aluminium dashboard (PR #13, d519921). Rules: docs/hack/protocols/design.md.

## 13:00 Live run 2 (hourly E2E)
- "a weekly meal prep plan for student athletes": createTree 9.8 s (incl. 5 CREEM launches), agent buyers 36.5 s, 15 visits, 4 buys, 4 paid, 4 webhooks 200. No budget shown to agents.
- Found: 3/5 live variants had off-need audiences ("indie hackers"), and agents passed for that reason. Sent to Kirill (variants lane).
- Earlier lost sale explained: one 10:13 webhook got 503 (15 s timeout while dev compiled); now ~30 ms.

## 13:10 World: learned audience fit (fit param)
- Seeded meal-prep tree (2 live generations, 22 agent sales) showed error stuck at 0.29 → 0.28. Cause: agents buy on audience fit (every variant with no buyer-type words on the page sold 0/3), and the old match factor only spans 0.9 to 1.1.
- New: `fitScore` (buyer label on the page + cares_about) enters predict as exp(fit * (score - 0.5)); `fit` is a twin param (prior median 1.5), learned by the SMC.
- Replay test (scripts/test-fit.mts, fresh twins, update on gen g, predict g+1, 10 seeds): |error| 0.355 → 0.214, log-lik -1.59 → -1.03. Caveat: fitScore was designed looking at this tree; confirm on the next fresh live tree.
- Backtest unchanged (world rho 0.53, AUROC 0.86). Note the 3-visit noise floor: a perfect model still scores ~0.2 |error| at n = 3.

## 13:20 Fit param: held-out check, motion approved
- Fresh live tree (drone pilots, 2 generations, 32 sales total on the laptop): fit learned vs fixed gives |error| 0.308 vs 0.309, log-lik -2.02 vs -2.13. No gain where audiences already match; a big gain (0.355 → 0.214) where they don't. Keep it: it never hurts, and it helps on mismatch.
- Kirill may add `motion` (pinned, lockfile, check green, never blocks demo clicks).

## 13:50 Real recorded purchases (REES46 cosmetics, Oct 2019), Vato approved the download
- Real conversion is 2.86% pooled, median product 2.8%; kappa across products is about 80; within-category price elasticity of conversion is -0.25.
- LLM buyers are 10-25x too eager and about 5x too price-sensitive; our price curve is too steep too. The kill rule (3 views, 0 sales) would kill 79% of good real products.
- Next: priors from REES46 (interest centred at about 3%, WTP sigma about 1.6); a posterior-based kill rule (Kirill's lane).
- Added src/proxy.ts: basic auth when DEMO_PASSWORD is set, for exposing the laptop through a tunnel (Vato is in Finland, the laptop in Luton).

## 14:40 Merges, error metric, side bet
- PR #15 and PR #16 merged (Kirill: audiences from buyer types; dashboard design with motion). The app was restarted in live mode.
- World `error` changed to pooled calibration: |predicted sales - real sales| / views. Stored reports recomputed: meal prep 0.133 → 0.064; drone 0.114 → 0.243 (agents bought 0/15 in gen 0, then 4/15).
- Side bet: storefront pipeline proven in test mode (PDF delivered through CREEM's File Downloads feature). Live publishing waits for Vato's key and his yes.

## 15:05 Seeded demo tree; products agents buy; tunnel
- Wedding-budget tree, 3 generations at 8 visits per variant: pooled error 0.174 → 0.016 → 0.055 (down 69%). 80 test sales on the laptop. This is the demo's "error falls" tree.
- Vato: "we need products agents will buy". New agent-shopper prompt for agent buyer types (task + owner limit, "I can do it myself").
  - Engine run on 2 agent-product ideas: agent-kind buyers bought 0 of about 10. They say they can write the text or code themselves.
  - In-market agents (scripts/test-agent-market.mts, 4 engines × 6 roles), buy rate by listing: text kit 26%, JSON playbook 13%, measured AI-buyer dataset 60%, real conversion priors 50%, prediction API 48%.
  - Conclusion: agents buy what they cannot generate (measured data, calibrated APIs), not LLM-written text.
- For agent buyers, LLM buyers are the target population, so here they are not a stand-in.
- Cloudflare quick tunnel failed 3 times (429, then timeouts on api.trycloudflare.com). Stopped retrying. Gate (src/proxy.ts + data/demo-password.txt) is ready for any tunnel.

## 13:30 EET (real clock) Merges, live store, checkout-cap bug, SO-101 as first use case
Note: earlier headings in this file are about 2 h ahead of the real clock.
- **Merged Kirill's PRs #17–#21** (UI asks, demo polish, product content, posterior kill rule, dark redesign). Main dc8a30d, 72 tests, then 73.
- **Price test with our own panel** (scripts/price-test.mts, 4 engines, about 23 visits per price):
  - Meal plan: 78% at €3, 61% at €15. Flat, so the panel gives no price signal here.
  - Drone checklist: 35% at €3 down to 4% at €15. Revenue per visit peaks at €7.
  - First-listing checklist: peaks at €9.
  - SO-101 dataset (robotics agents): 86% at €9, €19 and €49; 70% at €29 and €79.
- **Published live on CREEM (real money):** meal plan €9, drone checklist €7, first-listing checklist €9. Links in README. The meal plan is priced below the panel's €15 because real shoppers react to price far more than AI buyers do.
- **Real-shopper scale on the dashboard** (src/world/real.ts): agent buy rate rescaled to the 2.86% real-session level from REES46. Level is measured on people; ranking is the agents'. The ranking transfer is an untested assumption.
- **Bug found: paid sales were capped at 12 per buyer round** (`maxCheckouts ?? 12` in src/buyers/agent.ts).
  - At 8 visits per product (40 a round) agents wanted 18–26 buys, so recorded sales were censored at exactly 12.
  - The wedding tree recorded 12/40 in all three generations. Its "error down 69%" is partly the model learning the cap. **Do not show that number.**
  - The 3-visit demo flow (15 a round) rarely reaches 12, so live demos were mostly unaffected.
  - Fix: no default cap (commit after d70483a). Trees seeded under the cap get removed at demo reset.
- **Hero headline is fragile:** percent change from a small base showed "↑413%" for 0.034 → 0.173. To be replaced by "predicted X sales, got Y".
- **Observation:** on the drone tree, generation 1 children sold at 45% of visits (18 of 40 decided to buy) against 16% in generation 0, while the model predicted 13%. The model learns market-level parameters and gives children no credit for their parents' success. Open problem.
- **SO-101 dataset is the first use case (Vato, 13:20):** "price idk, use our own tool". Planted as tree-eb5c3e8275; the winning price and packaging go live on CREEM. Vato gave permission to publish.
  - Package improved: QA_REPORT.md (140 of 140 files pass; 168,000 samples at 5 ms), load example, and one written-up quirk (34 files with supply-voltage readings up to 19.7 V on a 12 V supply; cause not verified).
- **Not doing:** scraping open robot data for resale (licences, time).

## 14:30 EET The model decides how many to launch; tested on real purchase data
- Vato: "why 5 best?" → `pickLive` now launches the fewest variants whose combined Thompson probability of being the revenue-best reaches 90%, at least 2, at most the free card slots (5). On today's real trees the model wanted 11–20 for 90% cover (fewer on older trees: 20 at gen 0, 11 at gen 3), so the 5-card cap binds. It falls as the model learns.
- **Tested on real purchase data** (`scripts/policy-test-rees46.py`, REES46, 6,897 real products with >= 50 visitors; 300 trials per setting, 24 real products from one category, 10 rounds, each visit buys at the product's real conversion):

| Rule | Revenue, % of best possible (40 / 100 / 400 visits a round) | Final pick truly top 3 |
|---|---|---|
| No learning (5 at random) | 26 / 27 / 27 | 40 / 45 / 47% |
| Old rule (kill at 0 of 3) | 34 / 36 / 32 | 49 / 55 / 52% |
| Posterior kill, fixed 5 (PR #20) | 31 / 31 / 36 | 42 / 44 / 56% |
| **Model decides (now)** | **51 / 53 / 63** | **62 / 79 / 91%** |

- Caveats: this tests the launch/kill rule, not the LLM world model (REES46 products have no descriptions to score). The prior (2.86% conversion, κ 80) was fitted on the same month of data. Visits are split evenly over the live shelf.

## 15:10 EET Results page; out-of-sample check on November
- Launch-rule test repeated on REES46 cosmetics **November 2019** (7,677 products), with the prior fitted on October only: Primordial 59% of the best possible revenue and a true top-3 final pick 91% of the time; gut 28% and 52%; usual kill rule 37% and 56% (100 visits a round, 20 rounds, 300 trials). October gave 59% / 89%. The result holds on data the prior never saw.
- Demo app: "Results" button in the header opens the measured results (4 numbers, revenue chart, October/November table, agent-buyer chart, honest limits). Main screen has the Launch-this card, the pilot-buyers dot grid and the simulated-markets grid.
- Public site (gh-pages) rewritten to the simulate, pilot, decide story with the revenue chart and the SO-101 buy link.
- Multi-category store data (REES46 marketplace Oct 2019, 1.7 GB) downloaded; processing in the background.

## 15:40 EET Third dataset; live dashboard
- Launch-rule test on the **REES46 multi-category store, Oct 2019** (1.7 GB, mostly electronics, 320 categories), prior still from the cosmetics shop: Primordial 41% of the best possible revenue and a true top-3 final pick 78% of the time; no testing 21% and 30%; usual kill rule 35% and 31%. Weaker than on cosmetics (59% / 91%) because the prior comes from a different shop, but the order of the rules holds. That is 2.0x no testing and 1.2x the usual rule on revenue.
- Dashboard made live (Vato): animated race chart drawn in the app's own style (replaces the white PNG charts), count-up numbers on the Launch-this card, buyer dots that flicker and land, twinkling market guesses, breathing live light. "Gut" renamed "launching without testing" (it means 5 random picks, never changed).

## 16:30 EET Pitch spine, launch rule in dollars, human side from research
- **Pitch (Vato):** "No founder should launch on gut." Primordial is a world model for e-commerce with three verbs: predict, improve, correct. The spoken pitch is the top of `docs/pitch/PITCH.md`; everything else there is backup. In the app the model keeps the name "market twin". Rejected on the way: "evolutionary founding" as the headline, an agent-market-only pitch, a EUR 49 a month plan.
- **Launch rule:** `thompson_pooled_sharp` (Thompson sampling, posterior sharpening, pooled prior) at 3,000 trials earns $1,222 / $1,438 / $10,663 from 2,000 visits against $1,026 / $1,165 / $8,630 for an A/B test tuned in hindsight (cosmetics Oct, Nov hold-out, second shop). Quote dollars, never "points" or multiples. The app's visit split now follows the rule (`allocateVisits`); it still keeps 2-5 versions live with at least one visit each.
- **Humans and agents:** agent market is measured (four models, CREEM test-mode checkout), human market is modelled. `docs/RESEARCH.md` (22 sources), `docs/AGENT_FINDINGS.md` (models differ on who buys; no price ceiling found up to EUR 79), `docs/HARSH_TRUTH.md` (web-research sentiment and competitor prices do not improve the blind backtest, so they carry zero weight; leave-one-out rank correlation of the twin is 0.43, in-sample 0.53).
- **Fixes:** offers of physical products keep the typed idea and price; autopilot starts once after planting; one generation run per idea at a time; duplicate reports ignored.
- **In progress:** wider paired price test (find the price where revenue per agent visit peaks), synthetic-human panel checked against recorded purchases, per-idea Results report, guided demo mode. Kirill builds the story website; Devin's static version and Framer components wait in PR #33.
- **Judge question to prepare:** "physics is stationary, human behaviour is not." Answer: we do not assume it is; short horizon, closed loop, re-identify from every order. A forgetting factor for old orders is not built.
