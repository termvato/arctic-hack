# Primordial

**Decide what to launch with numbers, not gut.** Founders pick a product, an audience and a price by instinct, or they
build first and A/B test for weeks. Primordial does it the other way round:

1. **Simulate.** It writes 24 versions of your idea, and a market model built from the live web predicts which would sell.
2. **Pilot.** The best bets go on sale for real through [CREEM](https://creem.io). Buyers decide, and every sale corrects the model.
3. **Decide.** You get numbers on which version to launch and at what price.

Built in one day at NS27 Arctic Express (Keenable × CREEM track) by team Ambition.

![Dashboard](docs/img/dashboard.png)

## Why

Gut is usually wrong, and A/B testing only starts after the product is built and needs traffic most founders don't
have. Asking an AI gives an opinion that nothing ever corrects: we measured AI buyers buying **10 to 25 times more
often** than real shoppers. So Primordial uses simulation only to choose what to pilot, and lets real sales correct it.

## How it works

| Step | What happens | Built on |
|---|---|---|
| 1. Read the market | Finds who has this need and what they pay now | [Keenable](https://keenable.ai) web search |
| 2. Write 24 variants | Different price, audience, format and pitch | Claude |
| 3. Screen | 200 model "twins" of the market each predict sales; the 5 best bets launch | `src/world` (tempered SMC) |
| 4. Launch | Each variant becomes a real product with a checkout | CREEM products API |
| 5. Buyers visit | Agent buyers on 4 different models read the page and pay through the real checkout | CREEM checkout + webhooks |
| 6. Evolve | Twins that predicted wrong die. Products die only when the model is 90% sure they lose. Winners get children. | `src/evolve` |

## What we measured

![Revenue over 2,000 real visits](docs/img/revenue-race.png)

![Agent-buyer tests](docs/img/agent-tests.png)

- **The loop runs for real.** A new idea becomes 5 CREEM products in about 10 s. A round of agent buyers takes about
  40 s; every purchase is a real CREEM test-mode order confirmed by webhook.
- **The model's error falls as sales arrive.** On the demo tree: 0.174 → 0.016 → 0.055 over three generations
  (error = |predicted sales − real sales| / visits).
- **Blind backtest on 19 real launches.** Keenable's Time Machine shows the web only as it was before each launch, so
  there is no hindsight (0 leaked pages). We rank the launches at ρ 0.53, against 0.11 for price alone. A plain LLM gets
  0.49, so on the first guess we tie. We don't claim more.
- **Calibrated on 1.6 million real shop sessions** ([REES46 Open CDP](https://rees46.com/en/open-cdp)). Real people
  buy 2.9% of the time. The old rule "3 visits, no sale, kill it" would have killed 79% of products that sell well,
  so we replaced it. The dashboard rescales agent buy rates to this real level.
- **Our launch rule beats the usual ones on real purchase data.** On 1.6M real shop sessions (24 real products at a
  time, buying at their real rates, 300 trials), letting the model decide what to launch earned 63% of the best possible
  revenue against 27% with no learning and 32% for "kill at 0 sales in 3 visits", and its final pick was a true top-3
  product 91% of the time (400 visits a round; 51% and 62% at 40). This tests the launch rule, not the AI's first guess.
  ![Launch rules on real data](docs/img/policy-rees46.png)
- **Agents buy what they can't generate.** Text guides: 13–26%. Measured data: 50–60%. Real robot hardware data: 86%.
- **We priced our own products with it.** The buyer panel's revenue per visit peaked at €7 for a checklist and was
  flat up to €15 for a meal plan.

## First use case: pricing our own robot data

We had real data from our SO-101 robot arm and no idea what to charge for it, so we planted it in Primordial.
Over 3 generations it tried 15 versions (raw data pack, validation checklists, an "agent-ready" JSONL edition, a twin
fitter...) at €5 to €49 on agent buyers across 4 models. The raw trajectory pack at €49 earned the most per visit, and
a separate price sweep had 86% of robotics agents buying at €49. It is now on sale on CREEM's live store:

**[SO-101 Servo Trajectory Pack: 140 measured runs + twin params](https://www.creem.io/product/prod_2nuHkdz5tRdztAtEPWomkA), €49**
(168,000 samples, QA report included: 140 of 140 files pass).

Why data: in our tests agents bought guides they could have written themselves 13–26% of the time, measured data
50–60%, and real robot data 86%. Agents buy what they cannot generate.

## Pricing

Free: one idea in simulation. €49 a month: pilots on your own CREEM store. €2 per extra pilot run. Billed through CREEM.

## What is real and what is not

- CREEM products, checkouts, orders and webhooks in the engine are real, in CREEM **test mode**. The SO-101 pack above is in live mode.
- The buyers in the loop are AI agents (Claude, DeepSeek, Kimi, GLM), not people. They never see the model's numbers.
- Backtest outcomes are real launches from public sources, scored blind as of launch day.

## Run it

```
npm install
cp .env.example .env.local   # DATA_SOURCE=mock runs offline
npm run dev                  # http://localhost:3000
npm run check && npm run smoke
```

More: [the demo walkthrough](docs/DEMO.md), [findings, assumptions and open problems](docs/REVIEW.md),
[decision log](docs/DECISIONS.md).
