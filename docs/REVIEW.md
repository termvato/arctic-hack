# Primordial: review pack (3 Dec 2026, 13:30 EET)

This document is for an outside reviewer. Please challenge it: the business case, the method, and every claim below. Numbers are tagged **measured** (run today, reproducible from the repo), **modelled** (output of our model), **cited** (a paper or a page; some are marked "unverified"), or **inference** (our reasoning, not checked).

Repo: github.com/termvato/arctic-hack (main). Context: NS27 Arctic Express hackathon, main track Keenable × CREEM, brief "an agent people would pay for". Submission at 17:30: a public repo, a 2-minute video and a 90-second live pitch. Team: Vato (lead), Kirill, and several coding agents.

---

## 1. The problem we are fixing

People who launch small digital products (templates, checklists, guides, small tools) mostly guess: what to make, for whom, and at what price. Most launches sell little or nothing (**inference**; we have not measured a base rate).

The tools they have today give one of two things:
- **Opinions**, such as asking an LLM "is this a good idea?" The opinion is uncalibrated and never corrected by what happens next.
- **Simulations with no ground truth.** MiroFish (a large open-source "swarm prediction" engine on CAMEL-AI's OASIS) builds a world of thousands of LLM agents from seed documents and reports what they do. Nothing checks those agents against real outcomes.

Our claim: what's missing is not a better guess but a **closed loop**. Generate many variants, predict cheaply, launch a few for real, measure real purchases, correct the model, breed the winners, repeat. The prediction error should fall with every generation, and the user ends with a product, a price and an audience that have actually sold.

## 2. The business case (draft; please attack it)

- **Who pays:** indie makers and small teams that sell digital products, and agencies that test offers for clients. Later, possibly agent platforms that need products their agents can sell.
- **What they pay for:** "type an idea, get back a product, price and audience that has measured sales, plus the reasons", in hours instead of weeks.
- **How we'd charge:** a subscription, or a share of revenue through CREEM (CREEM is the merchant of record, so a revenue share is natural). **Inference:** no pricing research done.
- **Why now:** agents can now build products, create checkouts (the CREEM API) and read the web at a point in time (Keenable, including Time Machine). Agent buyers exist, and CREEM is publishing about agent commerce (cited: creem.io blog posts on selling AI agents, 2026).
- **Weak points we already see:**
  1. The "real buyers" in our demo are LLM agents (§5).
  2. We have no human sales yet.
  3. The backtest shows our predictions tie a plain LLM prompt (§4.4).

## 3. What is built (all on main, running)

| Part | What it does | Where |
|---|---|---|
| Needs and buyer types | Idea (or URL) → need. Keenable web evidence → 3–5 buyer types: label, share, median willingness to pay (WTP), WTP spread, what they care about. | src/needs, src/world `build` |
| Variants | 24 variants per generation: product type, title, pitch, audience, price. Full content is written only for the launched ones. Creating a tree takes 8–10 s (**measured**). | src/variants |
| World model | 200 "twins". Each is a parameter set (interest rate, WTP scale, price elasticity, per-type affinity, audience-fit weight). p_buy = Σ_types share × interest × affinity × P(WTP ≥ price) × exp(fit·(fitScore − 0.5)). A Beta posterior per variant: the twins are a prior worth at most 20 views. | src/world |
| Learning | Beta-binomial likelihood (κ = 30 overdispersion), adaptive tempered SMC with MH rejuvenation, 10% defensive particles from a 2× wider prior. | src/world `update` |
| Launch picker | 5 per generation by exploration sampling (q(1−q) on P(best revenue per view)) plus a BALD bonus; at most 2 per product type. | `pickLive` |
| Real loop | Each launched variant becomes a CREEM test-mode product. Agent buyers open the real checkout page and pay with the test card; the CREEM webhook records the sale. The sale is never written by our own code. | src/creem, src/buyers |
| Evolution | A variant dies at 3 or more views with 0 sales. The top 2 by real rate get 2 children each. | src/evolve |
| Sim swarm | A cheap LLM persona swarm with social proof, on Verda-hosted open models. Its output is stored as simulation only, never as sales. | src/sim-buyers |
| Backtest | 19 real launches, Jul–Nov 2026. Evidence comes from Keenable Time Machine as of launch day minus 1, against naive-LLM, prior-only, price-only and leaky baselines. | src/backtest |
| Dashboard | Forest of trees, live cards, error chart, twin field, backtest panel. | src/components |

Methods brief with sources: `docs/research/prediction-methods.md`.

## 4. Findings so far (measured unless tagged)

### 4.1 The live loop works end to end
- **Run 2:** createTree took 9.8 s, including 5 CREEM products. The agent buyer round took 36.5 s: 15 visits, 4 buys, 4 paid, 4 webhooks.
- **Totals on the demo laptop:** 3 live trees and 32+ real CREEM test orders. One webhook was lost earlier: a 503 while the dev server was compiling.

### 4.2 Our agent buyers were circular (fixed)
- When the agent was shown a budget drawn from our own WTP model, it bought 6/6 under budget and 0/3 over. That only echoed our assumption back.
- The budget is now removed from the prompt.

### 4.3 LLM buyers agree with the shape of our price curve, not its level
Same product, 10 personas per price, Claude Haiku:

| Price | Agents who bought | Model p_buy |
|---|---|---|
| €3 | 90% | 18% |
| €9 | 80% | 9.5% |
| €19 | 40% | 3.9% |
| €39 | 10% | 1.1% |
| €79 | 0% | 0.2% |

- The shape matches; the level is 5–10x higher.
- The Verda swarm is also about 10x above realistic web conversion. Its ranking: €3 26%, €9 31%, €19 14%, €39 7%, €79 0%.
- Literature agrees that LLMs overestimate WTP (cited: Reusens et al. 2026; Brand, Israeli & Ngwe, revised).
- **Four engines, same 8 personas** (meal-prep tree, after 2 generations of learning). Each cell is buys / valid replies; Kimi dropped some replies as unparseable:

| Price | Claude Haiku | DeepSeek | Kimi | GLM | Model p_buy |
|---|---|---|---|---|---|
| €3 | 6/8 | 6/8 | 5/7 | 6/8 | 35% |
| €9 | 4/8 | 5/8 | 5/7 | 6/8 | 18% |
| €19 | 2/8 | 2/8 | 3/5 | 5/8 | 5.6% |
| €39 | 1/8 | 0/8 | 1/6 | 2/8 | 1.0% |
| €79 | 0/8 | 0/8 | 0/8 | 0/8 | 0.1% |

- All four engines give the same shape. GLM is the most generous. After learning, the model's level is closer (35% vs about 75% at €3) but still low.

### 4.4 Backtest on 19 real launches (Time Machine, leaks = 0)
Score = revenue per view. Spearman ρ with a 90% bootstrap interval:

| Method | ρ | 90% interval | AUROC |
|---|---|---|---|
| World model with Time Machine evidence | 0.53 | 0.14–0.81 | 0.86 |
| Prior only, no evidence | 0.53 | | 0.90 |
| Naive Haiku, one prompt | 0.49 | | 0.76 |
| Price alone | 0.11 | | |
| Leaky (269 post-cutoff pages) | 0.54 | | 0.88 |

- The **evidence step adds nothing measurable** at n = 19. The model **ties a plain LLM**.
- The leaky run is not inflated, because nothing in the model reads outcomes.
- Haiku recognised none of the 19 products, so we see no memorisation.

### 4.5 Twin count
Synthetic recovery test, 12 hidden markets, held-out error in percentage points:

| | Prior | N = 50 | N = 200 | N = 1000 |
|---|---|---|---|---|
| κ = 30 | 6.2 | 1.40 | 1.33 | 1.28 |
| κ = 300 | | 0.81 | 0.65 | 0.59 |

- We moved to N = 200 (about 10 ms per update).
- **κ, not N, limits learning:** κ = 30 makes 400 views worth no more than about 40. The true correlation between visits is unknown.

### 4.6 Audience fit drives agent decisions
- **Meal-prep tree:** every variant whose page carries none of the buyer-type words sold 0/3, and well-targeted ones sold 2–3 of 3. Agents say so: "aimed at indie hackers, not me".
- **The fix:** a learned twin parameter `fit`.
- **Replay** (fresh twins, update on generation g, predict g+1, 10 seeds), next-generation |error|:

| Tree | Without fit | With fit |
|---|---|---|
| Meal prep (designed on this tree) | 0.355 | 0.214 |
| Drone pilots (held out) | 0.309 | 0.308 |

- Conclusion: fit helps when audiences are mismatched and is neutral otherwise.
- The mismatched audiences come from a generic audience list in the variant generator. That bug is being fixed.

### 4.7 The noise floor
- With 3 visits per variant, the observed rate can only be 0, 33, 67 or 100%. A perfect model still scores about 0.2 |error| (**modelled**: binomial expectation).
- So our "error drops each generation" chart is mostly noise at the demo's visit counts. Live trees showed 0.29 → 0.28, and 0.11 → 0.27.
- **Change (14:40):** the reported error is now pooled calibration, |predicted sales − real sales| / views per generation.
  - Recomputed: meal prep 0.133 → 0.064.
  - Drone 0.114 → 0.243. In generation 0, agents bought 0 of 15; in generation 1 they bought 4 of 15. The agents themselves swing a lot between rounds.


### 4.8 Real recorded purchases (REES46 cosmetics shop, Oct 2019; 1.6M product views, 41k products, attribution licence)
Script `scripts/rees46.py`. Views and buys counted per session.

**Measured on real shoppers:**
- Pooled conversion **2.86%**. Per product (50+ views): median 2.8%, p90 6.6%, p99 10.6%.
- Beta-binomial fit across products: mean 3.2%, **κ ≈ 80**.
- **Price elasticity of conversion within category: −0.25** (90% interval −0.28 to −0.23; 6,515 products, 211 categories). Conversion by price band:

| Price band | Conversion |
|---|---|
| $0–3 | 3.9% |
| $3–6 | 2.9% |
| $6–10 | 2.6% |
| $10–20 | 2.3% |
| $20–40 | 1.6% |
| $40+ | 1.0% |

- **Kill rule check:** of the 1,476 products that convert at 5% or more, **79% would be killed** by "0 buys in the first 3 views".

**What it means:**
- LLM buyers are **10–25x too eager**: 30–75% conversion against about 3%.
- They are also **far too price-sensitive**. From €3 to €39 they drop 9x, where real shoppers drop about 1.9x (13^−0.25). Our own price curve drops 16x, so it is also too steep.
- At real conversion rates a variant needs about 100 or more views before a kill decision means anything.
- **Caveats:** cosmetics, not digital products. The elasticity is cross-sectional within category (expensive items may also be better), not a randomised price test.

## 5. Assumptions

| # | Assumption | Status | Evidence / test |
|---|---|---|---|
| A1 | WTP per buyer type is log-normal, and P(buy) follows P(WTP ≥ price) | Form OK; **too steep** | REES46 elasticity is −0.25 (§4.8); LLM buyers and our curve are 5–10x steeper. The WTP spread must be much wider (σ ≈ 1.6) |
| A2 | The base interest rate (share of visitors in the market) is 1–90%, log-uniform | **Wrong for humans** | REES46: real conversion is about 3% (§4.8); the prior should centre on about 3% |
| A3 | Buyer types from web evidence (Keenable) beat a prior | **Not supported** | §4.4: evidence = prior at n = 19 |
| A4 | Visits are correlated, κ = 30 | **Untested** | §4.5: it caps learning; it should be fitted on real data |
| A5 | Audience fit matters, and its weight is learned | Supported for agents | §4.6; humans unknown |
| A6 | Agent buyers are a stand-in for reality | **Weak** | They are LLMs. Now multi-engine (Claude, DeepSeek, Kimi, GLM on Verda) so no single model's taste dominates; still not human |
| A7 | 3 views and 0 sales is enough to kill a variant | **Refuted for humans** | REES46: 79% of good products would be killed (§4.8). It only works with LLM buyers' inflated rates |
| A8 | Revenue per view is the right objective | Standard | cited: Misra et al. 2019 price bandits |
| A9 | The backtest outcomes (strong/weak launch) are labelled fairly | Partly | Labels come from public launch reports; n = 19 gives a 95% interval of about ±0.4 on ρ |

## 6. Open problems (ranked)

1. **No human purchase data.** Options:
   - (a) Humans buy with the test card: judges or the crowd at the event. No money, but real decisions.
   - (b) CREEM live mode at €1. Real revenue, but it needs account verification and delivery, and it breaks our test-only rule.
   - (c) **Done (§4.8). Calibrate on a public recorded dataset:** REES46 e-commerce events (view, cart, purchase, with price per product; cosmetics shop, 2019-Oct, 87 MB, no login, attribution licence). Fit κ (overdispersion), the price elasticity and the base conversion level on millions of real sessions, then use those as priors. Proposed next.
2. **The error chart is noise-dominated.** Fixes:
   - more visits per variant (cheap for decisions, slow for checkouts, about 40–70 s each, 3 in parallel);
   - use the model's buy probability (logprobs) instead of a sampled choice (cited: Sun & Zhang 2025, about 20x less variance);
   - show error against the noise floor;
   - use log-loss pooled per generation.
3. **Prediction ties a plain LLM.** The pitch claims the loop and the correction, not a better first guess. Is that enough for an "agent people would pay for"?
4. **We don't use MiroFish or OASIS.** We built our own swarm. MiroFish's stack is OASIS (CAMEL-AI social simulation), Zep memory and GraphRAG; it is AGPL (inference, not checked). Reusing OASIS for the social swarm is possible, but it is Python and our stack is TypeScript.
5. **The kill rule (A7) is too aggressive** at 3 views.
6. **Demo risk:** the live checkout takes 40–70 s, CREEM test mode depends on a third party, and a webhook can be lost while the dev server compiles.

## 6b. Side bet: real sales (in progress)
- Vato's CREEM store passed live verification. `scripts/storefront.mts`:
  - turns the 3 best agent-tested products into finished PDFs;
  - uploads them as CREEM product files (CREEM's File Downloads feature delivers them after payment);
  - creates one-time products at €3–6.
- Proven in test mode. The live publish waits for the live key and the team's yes.
- **CREEM Agentic Marketplace** (docs.creem.io/features/agentic-marketplace.md): AI agents search listings and buy, and file delivery is supported. It is invite-only; we will ask CREEM at the event. If we get in, these are real agent buyers with real money, which is the strongest possible version of our loop.
- Product site for verification: https://termvato.github.io/arctic-hack/

## 7. Questions for the reviewer

1. Is the business case real? Who would pay, and what would make them pay more than for "ask ChatGPT"?
2. Is "the loop that learns from real sales" a defensible edge, given that prediction alone ties a plain LLM?
3. What is the best, cheapest source of human ground truth in the next 3 hours?
4. Are the SMC and beta-binomial choices right for 3–15 observations per variant, or is a simpler hierarchical Beta model enough?
5. What should the 90-second pitch claim, and what should it avoid?
6. Is anything here overstated?

## 8. How to reproduce

```
npm run check && npm run smoke            # 66 tests, offline
npx tsx scripts/test-twins.mts 400        # §4.5
DATA_SOURCE=live npx tsx scripts/test-agents.mts <tree_id> 8   # §4.3, multi-engine
npx tsx scripts/test-fit.mts <tree_id>    # §4.6
npx tsx scripts/backtest.mts              # §4.4 (cached)
DATA_SOURCE=live npx tsx scripts/live-run.mts "<idea>" 3        # §4.1
```

The decision log with times is in `docs/DECISIONS.md`.
