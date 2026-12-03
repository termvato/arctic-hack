# Primordial

**Evolution for small online businesses.** Give it one sentence. It writes 24 versions of the product, a market model
picks 5, they go on sale through [CREEM](https://creem.io), buyers decide, losers die and winners breed. Every sale
corrects the model for the next generation.

Built in one day at NS27 Arctic Express (Keenable × CREEM track) by team Ambition.

![Dashboard](docs/img/dashboard.png)

## Why

Asking an AI whether an idea is good gets you an opinion that nothing ever corrects. Simulators that run thousands of
AI personas have the same problem at larger scale. We measured it: AI buyers buy **10 to 25 times more often** than
real shoppers do. Primordial's first guess is no better than anyone's. The difference is the loop: it launches,
measures and kills its own wrong hypotheses.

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
- **Agents buy what they can't generate.** Text guides: 13–26%. Measured data: 50–60%. Real robot hardware data: 86%.
- **We priced our own products with it.** The buyer panel's revenue per visit peaked at €7 for a checklist and was
  flat up to €15 for a meal plan.

## On sale now, for real money

The three best products the system grew are live on CREEM (not test mode):

- [Game-Week Fuel: 7-day meal-prep plan for high-school athletes](https://www.creem.io/product/prod_3twmXNLFim6Ve2pxmAcdTk), €9
- [First Flight: one-page pre-flight checklist for new drone pilots](https://www.creem.io/product/prod_4A6m6iM1wDrPz3Qb7qws1F), €7
- [The 1-Page First Listing Checklist for new hosts](https://www.creem.io/product/prod_6EtBb3Mo3HwwBZW8Du9g4), €9

## What is real and what is not

- CREEM products, checkouts, orders and webhooks in the engine are real, in CREEM **test mode**. The three products
  above are in live mode.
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
