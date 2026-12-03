# Primordial

**No founder should launch on gut.** Primordial is a world model for e-commerce. It predicts your launch outcome,
whether your buyers are humans or agents. It does three things:

1. **Predict.** Type your idea. Primordial writes 24 versions of the listing (price, audience, format, pitch), and the
   market twin, our world model of 200 candidate demand curves, predicts how each would sell, before you build anything.
2. **Improve.** It rewrites the launch, the price, the wording, the buyer, and keeps the versions that sell.
3. **Correct.** The best ones go behind real [CREEM](https://creem.io) checkout pages in test mode, where shopping agents
   on four different models visit and decide. Every test-mode order reweights the curves; the ones that predicted wrong die.

| | Agent market | Human market |
|---|---|---|
| Status | **Measured** | **Modelled** |
| Buyers | Shopping agents on four models, through CREEM checkout in test mode | The same model, calibrated to recorded human purchases (REES46: 2.86% conversion, price elasticity of conversion −0.25) |
| Tested by | Test-mode orders confirmed by CREEM's webhook | Blind backtest on 19 real launches (ρ 0.53 against 0.11 for price alone) and the launch rule on recorded shop data (below) |

Built in one day at NS27 Arctic Express (Keenable × CREEM track) by team Ambition.

Website: https://adaptable-office-877201.framer.app

![Dashboard](docs/img/dashboard.png)

## Why

Founders launch on gut, or burn weeks of traffic on A/B tests that only start after the product is built. And a
second kind of buyer is arriving that nobody has data on: AI agents now check out on their own, through OpenAI and
Stripe's Agentic Commerce Protocol, Google's AP2, Mastercard Agent Pay, Visa's Trusted Agent Protocol and CREEM's agent
marketplace. Studies find their price sensitivity differs by more than an order of magnitude between models
(PriceBench) and that model updates reshuffle what they buy (ACES). Sources: [docs/RESEARCH.md](docs/RESEARCH.md).

Asking an AI gives an opinion that nothing corrects, and agent buy rates are not human demand: we measured AI buyers
buying **10 to 25 times more often** than real shoppers. So the two markets stay separate: agent results are measured,
human results are modelled. In hardware terms, the market twin is the forward model, the CREEM pilot is
hardware-in-the-loop, and fitting the curves to orders is system identification.

## How it works

| Step | What happens | Built on |
|---|---|---|
| 1. Read the market | Finds who has this need and what they pay now | [Keenable](https://keenable.ai) web search |
| 2. Mutate into 24 variants | Different price, audience, format and pitch | Claude |
| 3. Screen | The market twin: 200 candidate demand curves, each predicting sales. The 5 best bets launch | `src/world` (tempered SMC) |
| 4. Launch | Each variant becomes a real product with a checkout | CREEM products API |
| 5. Buyers visit | Agent buyers on 4 different models read the page and pay through the real checkout | CREEM checkout + webhooks |
| 6. Evolve | Every sale reweights the curves; curves that predicted wrong die. Products die only when the twin is 90% sure they lose. Survivors breed the next generation. | `src/evolve` |

## What we measured


![Agent-buyer tests](docs/img/agent-tests.png)

- **The loop runs end to end.** A new idea becomes CREEM products in about 10 s. A round of agent buyers takes about
  40 s; every purchase is a CREEM test-mode order confirmed by webhook.
- **The market twin's error falls as sales arrive.** On the demo tree: 0.174 → 0.016 → 0.055 over three generations
  (error = |predicted orders − test-mode orders| / visits).
- **Blind backtest on 19 real launches.** Keenable's Time Machine shows the web only as it was before each launch, so
  there is no hindsight (0 leaked pages). We rank the launches at ρ 0.53, against 0.11 for price alone. A plain LLM gets
  0.49, so on the first guess we tie. We don't claim more.
- **Calibrated on 1.6 million recorded shop sessions** ([REES46 Open CDP](https://rees46.com/en/open-cdp)). Real people
  buy 2.9% of the time. Our first kill rule ("3 visits, no sale, kill it") would have killed 79% of products that sell
  well, so we replaced it. The dashboard rescales agent buy rates to this real level.
- **The launch rule, tested on recorded purchases from two real shops** (REES46: 24 real products per trial, 2,000
  simulated visits buying at each product's real conversion rate, 3,000 trials; `scripts/policy-test-fast.py`):

  | Rule | Average revenue from 2,000 visits (cosmetics Oct / Nov / second shop) | Final pick truly top 3 |
  |---|---|---|
  | Pick 5 at random, no testing | $425 / $462 / $2,833 | 48 / 54 / 30% |
  | Launch the 5 most expensive, never learn | $666 / $762 / $4,912 | 72 / 79 / 55% |
  | A/B test, split tuned in hindsight | $1,026 / $1,165 / $8,630 | 67 / 74 / 34% |
  | **Primordial's launch rule** | **$1,222 / $1,438 / $10,663** | **85 / 89 / 85%** |
  | Best possible (perfect hindsight) | $1,583 / $1,804 / $15,447 | |

  Our launch rule earns $1,222 against $1,026 for an A/B test tuned in hindsight, from the same 2,000 visits; 19% to
  24% more on all three datasets (19%, 23%, 24%). It ends on a truly top-3 product 85-89% of the time against 34-74%. Caveats: it is Thompson sampling with posterior sharpening and a pooled prior, a standard method, not our
  invention. The sharpening constant was tuned on cosmetics Oct only; Nov is a clean hold-out; the second shop is not
  fully blind. Visits are simulated at recorded purchase rates (REES46). The app's rule is close to but not identical
  to the tested rule (it keeps 2-5 versions live, at least one visit each, rounds of 16-20 visits). This tests the
  launch rule, not the AI's first guess. Details: [docs/LAUNCH_RULE.md](docs/LAUNCH_RULE.md).
- **Agents buy what they can't generate.** Text guides: 13–26%. Measured data: 50–60%. Real robot hardware data: 86%.
- **Buyer models.** Agent buyers run on four models: Claude, and DeepSeek, Kimi and GLM served by
  [Verda](https://verda.com)'s inference API, so no single model decides what "sells".

## First use case: pricing our own robot data

We had real data from our SO-101 robot arm and no idea what to charge for it, so we planted it in Primordial.
Over 3 generations it bred 15 versions (raw data pack, validation checklists, an "agent-ready" JSONL edition, a twin
fitter...) at €5 to €49 on agent buyers across 4 models. The raw trajectory pack at €49 earned the most per agent
visit. A separate sweep had agents buying about equally often from €9 to €49, so the price itself is not validated.
It is now on sale on CREEM's live store:

**[SO-101 Servo Trajectory Pack: 140 measured runs + twin params](https://www.creem.io/product/prod_2nuHkdz5tRdztAtEPWomkA), €49**
(168,000 samples, QA report included: 140 of 140 files pass).

Why data: in our tests agents bought guides they could have written themselves 13–26% of the time, measured data
50–60%, and real robot data 86%. Agents buy what they cannot generate.

## Business

In the demo the judges pick the idea and the price; Primordial shows what it would launch and the revenue result.
Our first customer is us: the robot data above is on sale on CREEM at €49, with no sales yet.

## What is real and what is not

- CREEM products, checkouts, orders and webhooks in the engine are real, in CREEM **test mode**. The SO-101 pack above is in live mode.
- The buyers in the loop are AI agents (Claude, DeepSeek, Kimi, GLM), not people. They never see the market twin's numbers.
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
