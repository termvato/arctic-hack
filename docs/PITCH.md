# Pitch (90 s, Vato). Every claim is traceable: sources under each part, numbers from the repo or docs/RESEARCH.md.

The quoted text is about 220 words for 80 s of talk plus 10 s of live demo. Rehearse it once with a timer.

**Headline:** A world model for e-commerce. We predict your launch outcome.

**One sentence:** Primordial is a world model for e-commerce. We predict your launch outcome, whether your buyers are humans or agents.

Inside the app the world model keeps its name, the market twin. Say once: "the market twin is our world model: 200 candidate demand curves corrected by every order."

**The problem (15 s)**
"Founders launch on gut, or burn weeks of traffic on A/B tests. And a second kind of buyer is arriving. AI agents now check out on their own, on rails from OpenAI and Stripe, Google, Visa, Mastercard and CREEM. Nobody has data on what they buy."
Sources: docs/RESEARCH.md B and sources 11-15 (ACP, AP2, Mastercard Agent Pay, Visa Trusted Agent Protocol, CREEM's agent marketplace). Studies find agents' price sensitivity spans more than an order of magnitude across models (PriceBench, source 9) and model updates reshuffle what they buy (ACES, source 7).

**What it does (15 s)**
"Type what you want to sell. Predict: the market twin is our world model, 200 candidate demand curves corrected by every order. Pilot: the best versions go behind real CREEM checkouts in test mode. Correct: orders reweight the curves. Decide: you launch the winner, at its price."
In hardware terms: the market twin is the forward model, the pilot is hardware-in-the-loop, and fitting the curves to orders is system identification. Between generations, versions are bred by evolutionary search. Sources: `src/world` (200 curves, tempered SMC), `pickLive` in `src/world/index.ts`, `src/evolve`, docs/DEMO.md.

**Humans or agents (15 s)**
"One model, two kinds of buyer. Agents: measured. Shopping agents on four models pay through the test checkout. Humans: modelled. Calibrated to recorded purchases, and tested blind on 19 real launches: 0.53 rank correlation, against 0.11 for price alone."

| | Agent market | Human market |
|---|---|---|
| Status | **Measured** | **Modelled** |
| What goes in | Shopping agents on four models (Claude; DeepSeek, Kimi, GLM through Verda) go through real CREEM checkout pages in test mode; their orders correct the model | The same model calibrated to recorded human purchases (REES46: 2.86% conversion, price elasticity of conversion −0.25) |
| How it is tested | Test-mode orders confirmed by CREEM's webhook | Blind on 19 real launches with Keenable's Time Machine: rank correlation 0.53 against 0.11 for price alone; a plain LLM gets 0.49, a tie. Launch rule on recorded shop data: $1,222 against $1,026 for an A/B test tuned in hindsight, same 2,000 visits |

Sources: `REAL` in `src/world/real.ts`, docs/DECISIONS.md 12:45 and 13:50, docs/LAUNCH_RULE.md.

**Our own case (15 s)**
"We had SO-101 robot-arm data. Agents bought it about as often at €79 as at €9: 14 of 20 against 18 of 21. So revenue per agent visit rose from €7.71 to €55.30, and we haven't found the peak yet. It's on CREEM at €49."

| Price | €9 | €19 | €29 | €49 | €79 |
|---|---|---|---|---|---|
| Agents that bought (20-21 visits per price) | 86% (18 of 21) | 86% | 70% | 86% | 70% (14 of 20) |
| Revenue per agent visit | €7.71 | | | | €55.30 |

- TODO (team lead): a wider price test is running. Fill in the price where revenue per agent visit peaks, with its source, when it lands. Until then say "we haven't found the peak yet".

The sweep counts agent buy decisions, 4 models pooled; it did not go through CREEM checkout. Revenue per visit peaks at the top price tested. Sources: `scripts/price-test.mts` (robotics-agent roles), docs/AGENT_FINDINGS.md section 3, docs/DECISIONS.md 13:30 EET, panel B of docs/img/agent-tests.png. Live product: [SO-101 Servo Trajectory Pack](https://www.creem.io/product/prod_2nuHkdz5tRdztAtEPWomkA).

**Proof (10 s)**
"On recorded shop data, our launch rule earned $1,222 against $1,026 for an A/B test tuned in hindsight, same 2,000 visits."
Caveats, keep them visible wherever this is claimed: it is Thompson sampling with posterior sharpening and a pooled prior, a standard method, not our invention; the sharpening constant was tuned on cosmetics Oct only, Nov is a clean hold-out, the second shop is not fully blind; visits are simulated at recorded purchase rates (REES46); the live app's rule is close to but not identical to the tested rule (it keeps 2-5 versions live, at least one visit each, rounds of 16-20 visits). Numbers: docs/LAUNCH_RULE.md.

**Honest limits (5 s)**
"No human has paid yet, and every human number is modelled."

**Live (10 s): follow docs/DEMO.md**
"Give us something to sell." Type it → Plant → agent buyers shop → read one buyer's reason aloud.

**Close (5 s)**
"Don't guess your launch. Predict it, then test it."

Each part maps to a judging criterion: see docs/RUBRIC.md.

## Do not claim
- Agent buy rates as human demand. Agent numbers are measured on agents; human numbers are modelled. Never mix them.
- A human number without the word "modelled", or a human demand forecast from agents alone.
- That the best version or price differs by model in our own data. docs/AGENT_FINDINGS.md finds n = 5 to 20 per cell, a hint only. What we can say: "On the same listing, models disagree about who buys. Claude-as-hobbyist bought 2 of 36; the other three bought 29 of 75." And: "None of the four models was put off by price up to €79 on our dataset."
- A peak price for the SO-101 data, until the wider test lands. Also not that €49 is validated or revenue-best: €79 earned more per agent visit.
- That the SO-101 price sweep produced orders. It counts agent buy decisions, with no checkout.
- "2.2x", "1.6x", "twice the revenue" or any multiple against random. Withdrawn 3 Dec 16:10: the 2.2x came mostly from our rule seeing prices when the random baseline did not.
- "Beats A/B testing on revenue" without its caveats (the caveats block under "Proof").
- The revenue result as "points" or with "% of best possible" as the headline. Quote dollars from the same 2,000 visits.
- A "usual rule". The "drop at 0 sales in 3 visits" rule was our own old rule.
- That we invented the launch rule. It is Thompson sampling, a standard method.
- "Real visits" or "real sales" for the demo. The demo has agent buyers and CREEM test-mode orders. The recorded-data test simulates visits at recorded purchase rates.
- That the dataset is listed on CREEM's agent marketplace, until it is. Today it is on CREEM's live store.
- "We take a share through CREEM", or any pricing plan. Nothing is decided.
- That we predict better than an LLM on the first guess: 0.53 against 0.49, a tie at n = 19.
- That agent buyers are humans. Say "agent buyers on four different models".
- Real-money sales: none yet.
- A different name for the model inside the app. In the app it is the "market twin"; "world model" is for the headline and docs.
- "Evolutionary founding" or "any founder, any product" as the headline. Evolutionary search is how versions are bred between generations.

## Likely judge questions
- *"Is it really a world model?"* "It's a world model of buyers, not of physics: 200 candidate demand curves, each a different guess at how buyers respond to price, audience and wording. Orders reweight them and the wrong ones die. In the app we call it the market twin."
- *"Has a human paid?"* "No. The buyers in the loop are agents, in CREEM test mode. The human side is modelled: calibrated to recorded purchases and tested on recorded shop data and 19 real launches. Our dataset is live on CREEM at €49 with no sales yet."
- *"How do you know the human side is right?"* "We don't measure it; we model it. It's calibrated to 2.86% conversion and a −0.25 price elasticity from recorded purchases (REES46), and ranks 19 real launches at 0.53 against 0.11 for price alone. A plain LLM gets 0.49, so on the first guess we tie. Whether agents rank products the way people do is untested."
- *"Why would agents' choices matter?"* "Because agents are starting to pay: ACP, AP2, Visa and Mastercard's agent payments, and CREEM's agent marketplace. When an agent buys, its choice is the sale. And model updates can reshuffle what agents buy (ACES), so it has to be measured."
- *"Isn't an agent just doing what its user says?"* "The user sets the task and a spending limit; CREEM's marketplace has owner-set limits. Inside that, the agent picks which listing and whether the price is worth it. Studies find strong position biases and price sensitivities that vary sharply across models (ACES), so the same instruction buys different things on different models."
- *"Why not just ask one LLM?"* "One LLM is one buyer. PriceBench finds price sensitivity spans more than an order of magnitude across 28 models and says it must be measured per model. We run four models and count orders through a real checkout, and on our own listing they disagree about who buys: Claude playing a hobbyist bought 2 of 36 visits, the other three models 29 of 75 (docs/AGENT_FINDINGS.md). On the first guess for human launches, a plain LLM ties our model: 0.49 against 0.53, n = 19."
- *"Why €49 and not €79?"* "We haven't found the peak yet; a wider price test is running." TODO (team lead): add why €49 was chosen for the live listing.
- *"What do you charge?"* "We haven't decided pricing yet. Today the only customer is us."
- *"How is this different from A/B testing?"* "An A/B test needs enough live traffic, and it needs tuning. On recorded shop data our rule earns $1,222 against $1,026 for an A/B test tuned in hindsight, from the same 2,000 visits, 19% to 24% more on all three datasets, and ends on a truly top-3 product 85-89% of the time against 34-74%. It is Thompson sampling with sharpening and a pooled prior, a standard method, not ours; the constant was tuned on one month and held out on the others."
- *"Your policy sees prices. What about a price-aware baseline?"* "From the same 2,000 visits on the cosmetics shop, launching the 5 most expensive and never learning earns $666, a tuned A/B test $1,026, and our rule $1,222. The order is the same on the other two datasets." (All from `scripts/policy-test-fast.py`, 3,000 trials; visits simulated at recorded purchase rates.)
- *"Who visits a seller's pilot?"* "Agent buyers on four models, in CREEM test mode. Then the winner goes on sale on the seller's own CREEM store. Sending real traffic to pilots is not built."
- *"Why not put all 24 on sale?"* "Visits are the scarce thing. The market twin puts the fewest versions on sale it needs to be 90% sure the best one is among them."
- *"Where is Verda?"* "Three of our four buyer models, DeepSeek, Kimi and GLM, run on Verda's inference API, and so does the simulated crowd."
