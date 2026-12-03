![Primordial, an e-commerce world model: don't guess what to launch, evolve it](docs/img/cover.png)

# Primordial

**No founder should launch on gut.**

Primordial is a closed-loop world model for e-commerce: it predicts how each version of your idea will sell, tests it with real checkouts, and corrects itself from every order.

**Website: https://adaptable-office-877201.framer.app**

[![One idea evolving over 3 rounds: 24 versions each round, the best go on sale, survivors breed, and the last round says what to launch](docs/img/pitch-evolution.png)](https://adaptable-office-877201.framer.app)

Also: [Spoken pitch](docs/PITCH.md) · 20-second guided demo: run the app, open `/?demo=1` (one minute: `/?demo=60`) ([docs/TOUR.md](docs/TOUR.md))

## Predict, improve, correct

**Predict.** Type your idea. A panel of synthetic humans, calibrated on recorded purchases, predicts how each version
would sell, before you build anything.

**Improve.** Price is just one parameter: audience, format, wording and price. It searches the whole launch, who it is
for, what form it takes, how it is worded and what it costs, and keeps the versions that sell.

**Correct.** It puts the best ones behind real checkouts and corrects its own model from every result, live.

![How it works: simulate 24 versions, pilot the best behind CREEM checkouts, decide which to launch](docs/img/pitch-how.png)

![The dashboard on a live idea: predicted against actual sales, the market twin, the predicted launch outcome and what mattered](docs/img/dashboard.png)

## What is in the app today

- **Market twin:** 200 candidate demand curves, reweighted by every order (`src/world`).
- **Versions:** 24 versions per idea, bred between generations from the survivors (`src/variants`, `src/evolve`).
- **Agent buyers** on four models (Claude; DeepSeek, Kimi, GLM through Verda) going through CREEM test-mode checkout (`src/buyers`, `src/creem`).
- **Simulated crowd / synthetic humans:** LLM personas whose buy rate is scaled to recorded shop sessions (`src/sim-buyers`).
- **Web research with Keenable** and the **Harsh truth** tile, the human-market verdict (`src/evidence`).
- **Results:** a prediction report per idea (`Report.tsx`).
- **By model** tile: each model as its own agent buyer (`ByModel.tsx`).
- **Guided demo** (`Tour.tsx`) and the **Can you beat it?** price challenge (`Challenge.tsx`).

## Results

Average revenue from the same 2,000 visits (`scripts/policy-test-fast.py`, 3,000 trials, [docs/LAUNCH_RULE.md](docs/LAUNCH_RULE.md)):

| Recorded dataset | Primordial's launch rule | A/B test, tuned in hindsight |
|---|---|---|
| Cosmetics shop, Oct 2019 | **$1,222** | $1,026 |
| Cosmetics shop, Nov 2019 (hold-out) | **$1,438** | $1,165 |
| Second shop, multi-category | **$10,663** | $8,630 |

Caveats:
- It is Thompson sampling with posterior sharpening and a pooled prior, a standard method, not our invention.
- The sharpening constant was tuned on cosmetics Oct only. Nov is a clean hold-out; the second shop is not fully blind.
- Visits are simulated at recorded purchase rates (REES46), not replayed sessions.
- The live app's rule is close to but not identical to the tested rule: it keeps 2-5 versions live, at least one visit each, in rounds of 16-20 visits.

Agent price finding ([docs/AGENT_FINDINGS.md](docs/AGENT_FINDINGS.md) section 6, buy decisions only, no checkout): with a
stated spending limit every model obeyed it completely (0 buys over the limit in 1,464 decisions); with no limit, the
revenue-best price for the SO-101 pack (€49 today) was €784 for Claude, €1,568 for DeepSeek and Kimi and €3,136 for GLM,
but these are ceilings for one listing with no competitor, on a doubling price grid, and not prices humans would pay.

![Agent buyer tests: price sweeps on PDFs and the SO-101 dataset, and the SO-101 run over 3 generations](docs/img/agent-tests.png)

## Honest limits

- The buyers in the loop are AI agents, in CREEM test mode.
- No human has paid.
- Human numbers are modelled, not measured.
- The launch rule is a standard method (Thompson sampling), not our invention.
- Samples are small: 20 to 30 agent decisions per price and model in the paired test.

## Run it

```
npm install
cp .env.example .env.local   # DATA_SOURCE=mock runs offline
npm run dev                  # http://localhost:3000
npm run check && npm run smoke
```

- **Mock** (`DATA_SOURCE=mock`, the default): offline, free and deterministic; orders are simulated.
- **Live** (`DATA_SOURCE=live`): needs the keys in `.env.example` (Anthropic, Keenable, CREEM test mode, Verda) and `creem listen` forwarding webhooks.

Docs:
- [PITCH](docs/PITCH.md): the spoken pitch and the backup for questions.
- [DEMO](docs/DEMO.md): the live walkthrough and what to do if something fails.
- [TOUR](docs/TOUR.md): the guided demo steps.
- [RESEARCH](docs/RESEARCH.md): sources on agent commerce and LLM shoppers.
- [AGENT_FINDINGS](docs/AGENT_FINDINGS.md): what agent buyers on four models buy, and at what price.
- [HARSH_TRUTH](docs/HARSH_TRUTH.md): the human-market verdict.
- [LAUNCH_RULE](docs/LAUNCH_RULE.md): the launch rule against a tuned A/B test.
- [DECISIONS](docs/DECISIONS.md): the decision log.

## Team

Team Ambition, NS27 Arctic Express, Keenable × CREEM track. Sponsors used: Keenable (web
research, Time Machine backtest), CREEM (checkout, webhooks), Verda (three of the
four buyer models and the crowd).
