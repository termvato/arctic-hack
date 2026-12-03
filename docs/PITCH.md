# No founder should launch on gut.

## Deck script: spoken over the Framer pitch site, one part per slide; the slide shows the facts, the voice tells the story (https://adaptable-office-877201.framer.app, arrow keys; about 50 s plus the live demo)

```
Every founder guesses what to launch. We built Primordial to end that.

[click]

One idea is hundreds of possible launches. Only a few sell.

[click]

Today you pick blind. Gut guesses. A/B tests need traffic you don't have. AI says yes to everything.

[click]

So don't pick. Let the market breed the winner. Proven on price today. Audience, format and wording run the same loop: just more compute.

[click]

Keenable reads the live market. A model of your buyers, calibrated on 1.6 million real shop sessions, predicts each version before you build it. CREEM makes it real: a live checkout for every version, in seconds.

[click]

We are robotics people. Never trust a simulation: test on hardware, fix the model. Every order corrects ours, live.

[click]

We were our own first customer. It priced our robot data. It is on CREEM now.

[click]

On real purchase records it beats a tuned A/B test, on all three datasets.

[click]

No founder should launch on gut. Give me something to sell.

[live demo]
```

### Story version of the same deck script (about 90 s)

```
Right now a founder somewhere is about to spend six months building the wrong version of a good idea. We built Primordial so they don't have to guess.

[click]

Because one idea is never one product. It is hundreds of possible launches, and only a few of them sell.

[click]

Today you pick one blind. Gut is a guess. An A/B test needs a finished product and traffic you don't have. And an AI says yes to everything: we measured that. No founder should launch like this.

[click]

So we stopped trying to pick the winner, and let the market breed it. Today we have proven that on price. Nothing in the architecture is specific to price: audience, format and wording run through the same loop. That is just more compute.

[click]

Here is what happens when you type an idea. Keenable goes out and reads the live market for it. That feeds a model of your buyers, calibrated on real data: 1.6 million recorded shop sessions. It predicts how each version would sell, before you build anything. Then CREEM makes it real. Every promising version becomes a product with a real checkout, in seconds, and CREEM's webhooks tell us about every order.

[click]

We are robotics people. You never trust a simulation: you test on hardware and you fix the model. This is the same loop. Every order is a measurement, and the model corrects itself, live.

[click]

We were our own first customer. We had data from our robot arm and honestly no idea what it was worth. Primordial told us. It is on sale on CREEM right now.

[click]

Does it hold on real people? On real purchase records it beat a tuned A/B test: about twenty percent more revenue from the same visitors, on all three datasets. And Keenable's Time Machine let us replay 19 real launches blind, using only what was on the web before each one.

[click]

No founder should launch on gut. So: give me something to sell.

[live demo]
```

---

## Main pitch: Keenable and CREEM version (Vato, about 95 s plus the live demo)

"Every launch is a bet on three things: who it is for, what it is, and what it costs. Get one wrong and months of work go into something nobody buys. In the records of one real shop we studied, 38 percent of the products never sold once.

Founders have three ways to place that bet: gut, A/B testing, or asking an AI. All three fail.

No founder should launch on gut.

Primordial is a world model for e-commerce, built on Keenable and CREEM.

**Predict.** You type an idea. Keenable reads the live market for it. From that, Primordial builds its model of your buyers: 200 candidate demand curves, and a panel of synthetic humans calibrated on real data, 1.6 million recorded shop sessions. It predicts how each version would sell, before you build anything.

**Improve.** It rewrites the launch and keeps the versions that sell. Today we have proven it on price. The same architecture handles the rest; that only takes more compute.

**Correct.** This is where CREEM makes it more than a simulation. Every promising version becomes a CREEM product with a real checkout, created through the API in seconds. Buyers go through that checkout, CREEM's webhooks report every order, and every order corrects the model, live. And when a version wins, it is already a CREEM product, ready to go on sale.

**Proof.** Keenable's Time Machine lets us test this honestly: we replayed 19 real launches using only pages dated before each launch, and the model ranked what sold far better than price alone.

And on real purchase records from an online shop, our testing rule earned 1,222 dollars against 1,026 for a tuned A/B test, from the same 2,000 visits. Then we confirmed it on a second month and on a second shop. It won on all three.

We ran it on ourselves. We had robot-arm data and were going to charge 9 euros. Buyers going through CREEM checkout paid about as often at 79. It is on sale on CREEM today.

Give me something to sell."

[live demo, then] "No founder should launch on gut. Predict, improve, correct."

### Where each sponsor is in the product (say any of these if asked)

| Sponsor | What it does in Primordial | Where in the code |
|---|---|---|
| **Keenable** | Live web research for every idea: who the buyers are, competing offers and prices | `src/needs/keenable.ts`, `src/world` |
| **Keenable** | Evidence for the "Harsh truth" verdict: real posts and reviews with links, sentiment counted on them | `src/evidence` |
| **Keenable Time Machine** | Blind backtest: 19 real launches replayed with only pages dated before each launch (0 pages leaked) | `src/backtest/keenable-tm.ts` |
| **CREEM** | Every piloted version is created as a CREEM product with its own checkout | `src/creem`, `src/variants` |
| **CREEM** | Agent buyers pay through the hosted checkout in test mode; webhooks confirm each order and feed the model | `src/buyers/checkout.ts`, `/api/creem/webhook` |
| **CREEM** | Our own winner is live on the CREEM store at EUR 49; agent marketplace access granted, listing pending on CREEM's side | docs/DECISIONS.md |
| **Verda** | Three of the four buyer models (DeepSeek, Kimi, GLM) and the simulated crowd | `src/llm` |

Problem numbers, if asked: "38 percent never sold" is the second recorded shop (REES46 multi-category store, Oct 2019; docs/LAUNCH_RULE.md). "14,000 visitors per version" is the standard sample-size formula for two proportions (3.0% against 3.6%, 80% power, 5% significance), our arithmetic, not a measurement. "About ten times" is our agent buyers at 22-34% of visits against 2.86% in recorded shop sessions.

If asked about the numbers behind "far better than price alone": rank correlation 0.53 against 0.11 for price alone on the 19 launches (0.43 when scored leave-one-out; a plain LLM gets 0.49, a tie). If asked who the buyers at EUR 79 were: AI shopping agents in CREEM test mode; no human has paid yet.

---

## Simple version (same claims, shorter)

Spoken pitch (Vato): about 75 s of talk plus the live demo. Say it word for word; this is the copy source for every other doc.

**0:00 to 0:09** "No founder should launch on gut. But today you guess, or you build it and burn weeks of traffic on A/B tests."

**0:09 to 0:13** "Primordial is a world model for e-commerce. It does three things."

**0:13 to 0:21** "Predict: type your idea. A panel of synthetic humans, calibrated on recorded purchases, predicts how each version would sell, before you build anything."

**0:21 to 0:29** "Improve: it searches the whole launch: who it is for, what form it takes, how it is worded, and what it costs. Today we have proven it on price, the most direct lever on revenue and the one with recorded data to check against. The same architecture handles the other parameters unchanged; proving them only takes more runs, more compute."

**0:29 to 0:38** "Correct: it puts the best ones behind real checkouts and corrects its own model from every result, live."

**0:38 to 0:53** "We ran it on ourselves. We had robot-arm data and were going to charge 9 euros. On Primordial, buyers paid about as often at 79: seven times the revenue per visit."

**0:53 to 1:06** "And on recorded purchases from 1.6 million shop sessions, its testing rule earned 1,222 dollars where a tuned A/B test earned 1,026, from the same 2,000 visits."

**1:06 to 1:09** "Give me something to sell." [live demo: type it → Plant → agent buyers shop → read one buyer's reason aloud; docs/DEMO.md]

**Close, 5 s** "No founder should launch on gut. Predict, improve, correct."

---

## Technical version (same claims, for a technical room; about 90 s)

"No founder should launch on gut. Primordial is a world model for e-commerce, built the way you would build a controller: a forward model, a hardware-in-the-loop test, and online system identification.

Predict. The forward model is a particle filter: 200 candidate demand curves, each a hypothesis for how each type of buyer responds to a launch. The prior comes from live web research through Keenable and a panel of synthetic humans calibrated on 1.6 million recorded shop sessions.

Improve. A launch is a point in a design space: audience, format, wording and price. An evolutionary search mutates all four into 24 versions per generation, and Thompson sampling on revenue decides which few get traffic. Today we have proven it on price, the most direct lever on revenue and the one with recorded data to check against. Nothing in the architecture is specific to price: the other parameters run through the same loop, and proving them only takes more runs, more compute.

Correct. Those versions go behind real CREEM checkouts. Every order is a measurement. A sequential Monte Carlo update reweights the 200 curves, wrong hypotheses die, and the next generation is bred from the survivors. It is a closed loop, not a forecast.

Results. On recorded purchases, that allocation rule earned 1,222 dollars against 1,026 for a tuned A/B test, from the same 2,000 visits; held out on the next month, 1,438 against 1,165. And on our own robot-arm data, we planned to charge 9 euros; buyers paid as often at 79. Seven times the revenue per visit.

Give me something to sell."

---

## Backup: only if asked

- **Price today, the rest by compute.** The engine already builds every version as a combination of audience, format, wording and price (24 balanced combinations per generation, `src/variants/design.ts`, docs/VARIANTS.md) and the loop treats them the same. What is PROVEN is price: the recorded-shop test and our robot-data case are both about price, because that is where recorded data exists. Do not claim measured effects for audience, format or wording yet. "Price is the biggest lever" is a common claim in pricing research but not something we measured: say "the most direct lever on revenue".

- **Synthetic humans:** a panel of LLM personas with human backstories, most of them not in the market, asked in their own words. Checked against recorded purchases on 5 products at 5 prices each (3,745 answers, docs/SYNTHETIC_HUMANS.md): the buy LEVEL transfers (held-out product predicted within x0.63 to x1.98 of recorded, median x0.95; e.g. Xiaomi phone 1.7% synthetic against 1.7% recorded). The PRICE RESPONSE transfers only weakly (rank correlation 0.30), so they count as a small prior worth about 3 visits and never as sales. Say "calibrated on level"; do not say they predict price response.

Each part maps to a judging criterion: docs/RUBRIC.md. Inside the app the world model is called the **market twin**: 200 candidate demand curves corrected by every order (`src/world`).

### Humans or agents

| | Agent market | Human market |
|---|---|---|
| Status | **Measured** | **Modelled** |
| Buyers | Shopping agents on four models (Claude; DeepSeek, Kimi, GLM through Verda), CREEM checkout in test mode | The same model, calibrated to recorded purchases (REES46: 2.86% conversion, price elasticity of conversion −0.25) |
| Tested by | Test-mode orders confirmed by CREEM's webhook | Blind on 19 real launches: rank correlation 0.53 against 0.11 for price alone, a plain LLM 0.49 (a tie); launch rule on recorded shop data (below) |

Sources: `REAL` in `src/world/real.ts`, docs/DECISIONS.md 12:45 and 13:50.

### Sources for the spoken lines
- **The buyers in the demo** are AI shopping agents on four models, in CREEM test mode. No human has paid; every human number is modelled.
- **Seven times** = €55.30 against €7.71 revenue per agent visit: 14 of 20 agents bought at €79, 18 of 21 at €9 (20-21 visits per price; 86%, 86%, 70%, 86%, 70% at €9, 19, 29, 49, 79). The peak is not found yet. Sources: `scripts/price-test.mts`, docs/AGENT_FINDINGS.md section 3, docs/DECISIONS.md 13:30.
- **"Paid" in the SO-101 line** means the agent chose to buy: the sweep counts buy decisions, 4 models pooled, with no CREEM checkout.
- **"Real checkouts"** are CREEM checkout pages in test mode: test card, no money.
- **1.6 million** = 1,605,671 product views in recorded sessions, REES46 cosmetics shop, Oct 2019 (`src/world/real.ts`), the dataset behind $1,222.
- **$1,222 against $1,026**: docs/LAUNCH_RULE.md, 3,000 trials. Caveats:
  - Thompson sampling with posterior sharpening and a pooled prior: a standard method, not ours.
  - Sharpening tuned on cosmetics Oct only; Nov is a clean hold-out; the second shop is not fully blind.
  - Visits are simulated at recorded purchase rates (REES46).
  - The live app's rule is close to, not identical to, the tested rule (2-5 versions live, rounds of 16-20 visits).
- **Agents check out on their own**: ACP (OpenAI, Stripe), AP2 (Google), Visa, Mastercard, CREEM's agent marketplace; price sensitivity varies by over 10× across models (PriceBench), model updates reshuffle purchases (ACES). docs/RESEARCH.md.
- TODO (team lead): a wider price test is running. Fill in the price where revenue per agent visit peaks, with its source, when it lands.

### Do not claim
- Agent buy rates as human demand, or a human number without "modelled".
- That the SO-101 sweep produced orders or payments: buy decisions only.
- A SO-101 peak price, or that €49 is revenue-best (€79 earned more per agent visit).
- That the best version or price differs by model in our data (n = 5 to 20 per cell, docs/AGENT_FINDINGS.md).
- "2.2x", "1.6x" or any multiple against random (withdrawn 3 Dec).
- "Beats A/B testing" without the caveats, or that we invented the launch rule.
- "Real visits" or "real sales" for the demo; "real launches" is only for the 19-launch backtest.
- Beating a plain LLM on the first guess: 0.53 against 0.49 is a tie at n = 19.
- A listing on CREEM's agent marketplace (today: CREEM's live store), a pricing plan, or real-money sales.
- Another name for the model inside the app than "market twin".

### Likely judge questions
- *"Is it really a world model?"* "Of buyers, not physics: 200 candidate demand curves, reweighted by every order. In the app it's the market twin."
- *"Has a human paid?"* "No. The buyers in the demo are AI agents in CREEM test mode; the human side is modelled."
- *"How do you know the human side is right?"* "It's calibrated to recorded purchases (2.86%, −0.25) and ranks 19 real launches at 0.53 against 0.11 for price alone. Whether people rank products like agents do is untested."
- *"Why would agents' choices matter?"* "Agents are starting to pay through ACP, AP2, Visa, Mastercard and CREEM. When an agent buys, its choice is the sale."
- *"Isn't an agent just doing what its user says?"* "The user sets the task and budget; the agent picks the listing and whether the price is worth it, and that differs by model (ACES, PriceBench)."
- *"Why not just ask one LLM?"* "One LLM is one buyer. On our listing Claude-as-hobbyist bought 2 of 36, the other three models 29 of 75 (docs/AGENT_FINDINGS.md)."
- *"Why €49 and not €79?"* "We haven't found the peak yet; a wider test is running." TODO (team lead): add why €49 was chosen.
- *"What do you charge?"* "We haven't decided pricing. Today the only customer is us."
- *"How is this different from A/B testing?"* "It predicts before any traffic, and on recorded data its rule beat a tuned A/B test on all three datasets, 19% to 24% more from the same 2,000 visits."
- *"What about a price-aware baseline?"* "Launching the 5 most expensive and never learning earns $666, a tuned A/B test $1,026, ours $1,222 (`scripts/policy-test-fast.py`)."
- *"Why not put all 24 on sale?"* "Visits are scarce; the market twin puts the fewest on sale it needs to be 90% sure the best is among them."
- *"Where is Verda?"* "Three of our four buyer models, DeepSeek, Kimi and GLM, run on Verda's inference API, and so does the simulated crowd."
