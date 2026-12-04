![Primordial, an e-commerce world model: don't guess what to launch, evolve it](docs/img/cover.png)

# Primordial: a closed-loop world model for e-commerce

**Type a product idea. Primordial predicts how each version of it will sell, puts the best ones behind
real checkouts, and corrects its own model from every order.** No founder should launch on gut.

Built by two people and their coding agents in one day, at the NS27 Arctic Express hackathon
(3 December 2026), Keenable × CREEM track.

| | |
|---|---|
| Website and pitch deck | https://adaptable-office-877201.framer.app |
| Spoken pitch | [`docs/pitch/PITCH.md`](docs/pitch/PITCH.md) |
| 20-second guided demo | run the app, open `/?demo=1` ([`docs/pitch/TOUR.md`](docs/pitch/TOUR.md)) |
| Launch rule against a tuned A/B test | [`docs/LAUNCH_RULE.md`](docs/LAUNCH_RULE.md) |
| What agent buyers pay, on four models | [`docs/AGENT_FINDINGS.md`](docs/AGENT_FINDINGS.md) |

[![One idea evolving over 3 rounds: 24 versions each round, the best go on sale, survivors breed, and the last round says what to launch](docs/img/pitch-evolution.png)](https://adaptable-office-877201.framer.app)

## Abstract

One idea is never one product. It is hundreds of possible launches (who it is for, what form it
takes, how it is worded, what it costs) and only a few of them sell. Today a founder picks one
blind: gut is a guess, an A/B test needs a finished product and traffic, and a language model says
yes to everything. Primordial treats the launch as a control problem with a model in the loop. A
**market twin**, 200 candidate demand curves with a prior from recorded shop sessions, predicts
revenue for every version before anything is built. The best versions go on sale behind real
CREEM checkouts, AI agent buyers on four models shop them, and every order reweights the twin. The
survivors breed the next generation, and after a few rounds the app says which version to launch
and how sure it is. On three recorded-purchase datasets the rule that decides what stays on sale
earned more revenue than an A/B test tuned in hindsight.

## Contributions

1. **A market twin that learns from orders.** 200 candidate demand curves, reweighted by tempered
   sequential Monte Carlo on every order, with a pooled prior from recorded sessions (`src/world`).
2. **A launch rule tested against a tuned A/B test.** Thompson sampling with a sharpened posterior
   decides which versions stay live and how visits are split (`scripts/policy-test-fast.py`).
3. **Versions as combinations, not prices.** Each generation is 24 balanced combinations of
   audience, format, pitch angle and price; children change one or two of them
   (`src/variants`, `src/evolve`).
4. **A real checkout in the loop.** Every live version is a CREEM test-mode product; orders arrive
   by webhook and correct the model within the same round (`src/creem`, `src/buyers`).
5. **Agent buyers measured per model.** Claude, DeepSeek, Kimi and GLM as separate buyer
   populations, with a paired price test across all four (`scripts/paired-model-test.mts`).
6. **Synthetic humans used as a prior, never as sales.** Language-model personas scaled to recorded
   purchase rates, weighted as about 3 visits of evidence (`src/sim-buyers`).
7. **A checked human-market verdict.** Web evidence from Keenable plus sentiment, backtested on 19
   real launches; the signals did not help, so they carry zero weight (`src/evidence`).
8. **A guided demo that replays a recorded run** in 20 seconds (`src/components/Tour.tsx`).

## Results

All numbers come from this repository's scripts and logs.

**Launch rule.** Average revenue from the same 2,000 visits, 3,000 trials
([`docs/LAUNCH_RULE.md`](docs/LAUNCH_RULE.md)):

| Recorded dataset | Primordial | A/B test, tuned in hindsight | Random | Best possible |
|---|---|---|---|---|
| Cosmetics shop, Oct 2019 | **$1,222** | $1,026 | $425 | $1,583 |
| Cosmetics shop, Nov 2019 (hold-out) | **$1,438** | $1,165 | $462 | $1,804 |
| Second shop, multi-category | **$10,663** | $8,630 | $2,833 | $15,447 |

The final pick was truly in the top 3 in 85%, 89% and 85% of trials, against 67%, 74% and 34% for
the A/B test.

**Everything else we measured:**

| Experiment | Setup | Result |
|---|---|---|
| Agent spending limits | 4 models, 1,464 buy decisions with a stated budget | 0 buys over the limit |
| Agent price ceiling | SO-101 dataset pack, no stated limit, doubling price grid | revenue-best price €784 (Claude), €1,568 (DeepSeek, Kimi), €3,136 (GLM) |
| Twin against 19 real launches | leave-one-out rank correlation | twin 0.43; twin plus web signals 0.16; price alone −0.13 |
| Synthetic humans | 3,745 answers on 5 recorded products × 5 prices | buy-rate level transfers (median ratio ×0.95); price response is weak (median rank correlation 0.30) |
| Speed | live mode | 24 versions generated in 17.8 s; one autopilot round in about 37 s |

Details: [`docs/AGENT_FINDINGS.md`](docs/AGENT_FINDINGS.md),
[`docs/HARSH_TRUTH.md`](docs/HARSH_TRUTH.md),
[`docs/SYNTHETIC_HUMANS.md`](docs/SYNTHETIC_HUMANS.md).

![Agent buyer tests: price sweeps on PDFs and the SO-101 dataset, and the SO-101 run over 3 generations](docs/img/agent-tests.png)

## Honest limits

- The buyers in the loop are AI agents, in CREEM test mode. No human has paid.
- Human numbers are modelled, not measured.
- Price is the parameter that is proven. Audience, format and wording run through the same loop
  but have not been tested against recorded data.
- The launch rule is Thompson sampling, a standard method. Its sharpening constant was tuned on
  the October data only; November is a clean hold-out, the second shop is not fully blind.
- Visits in the launch-rule test are simulated at recorded purchase rates, not replayed sessions.
- On the 19 launches a plain language model scores about the same as the twin in-sample
  (0.49 against 0.53).
- Samples are small: 20 to 30 agent decisions per price and model in the paired test.

## The day in numbers

| | |
|---|---|
| Time | one day, first commit 09:37, last 16:51 (CET) |
| People | 2, with Claude Code and Devin agents |
| Commits | 195 on `main` |
| Pull requests | 43 |
| Code | 111 TypeScript source files, about 12,900 lines |
| Tests | 192 in 23 files, run by `npm run check` |

## Team

Team Ambition.

| Person | Built |
|---|---|
| Vato | The market twin, the launch rule and its tests, agent and synthetic buyers, the CREEM loop, the experiments and the pitch |
| Kirill | The dashboard design and interaction, the evolution view, the Framer website and stage deck |

Sponsor tools: **Keenable** (live web research and the Time Machine backtest), **CREEM**
(products, checkouts, webhooks), **Verda** (three of the four buyer models and the crowd).

## Related work

Language models reproduce the direction of human choices more reliably than the level
([Horton](https://arxiv.org/abs/2301.07543), [Argyle et al.](https://doi.org/10.1017/pan.2023.2)),
and their willingness to pay is often wrong
([Brand, Israeli and Ngwe](https://papers.ssrn.com/sol3/papers.cfm?abstract_id=4395751),
[Gui and Toubia](https://arxiv.org/abs/2312.15524),
[Reusens et al.](https://arxiv.org/abs/2602.09802)). That is why synthetic humans here are a
prior and real checkouts are the measurement. Shopping agents are a market of their own, with
biases that differ by model ([ACES](https://arxiv.org/abs/2508.02630),
[ABxLab](https://arxiv.org/abs/2509.25609),
[PriceBench](https://aclanthology.org/2026.emnlp-industry.57.pdf),
[Magentic Marketplace](https://arxiv.org/abs/2510.25779)), which is why agent buyers are measured
per model. All 22 sources, with what was verified: [`docs/RESEARCH.md`](docs/RESEARCH.md).

## Next

- Human buyers: a real launch with paying people, to test the human side of the model.
- The other parameters against recorded data: audience, format and wording, as price is today.
- A forgetting factor, so the twin follows a market that drifts.

The rest of this README is the working manual.

## How it works

```mermaid
flowchart LR
    I["idea"] --> R["Keenable<br/>live market research"]
    R --> V["24 versions<br/>audience, format, angle, price"]
    V --> T["market twin<br/>200 demand curves"]
    T -- "predicted revenue" --> L["launch rule<br/>which versions go live"]
    L --> C["CREEM checkouts"]
    C --> B["buyers<br/>agents on 4 models"]
    B -- "orders (webhook)" --> T
    L -- "survivors breed" --> V
    T --> D["what to launch,<br/>and how sure"]
```

![How it works: simulate 24 versions, pilot the best behind CREEM checkouts, decide which to launch](docs/img/pitch-how.png)

![The dashboard on a live idea: predicted against actual sales, the market twin, the predicted launch outcome and what mattered](docs/img/dashboard.png)

## Run it

```
npm install
cp .env.example .env.local   # DATA_SOURCE=mock runs offline
npm run dev                  # http://localhost:3000
npm run check && npm run smoke
```

- **Mock** (`DATA_SOURCE=mock`, the default): offline, free and deterministic; orders are simulated.
- **Live** (`DATA_SOURCE=live`): needs the keys in `.env.example` (Anthropic, Keenable, CREEM test
  mode, Verda) and `creem listen` forwarding webhooks to `/api/creem/webhook`.
- **Guided demo:** `/?demo=1` (20 seconds) or `/?demo=60` (one minute).

## Repository map

| Path | What |
|---|---|
| `src/world` | the market twin and the launch rule |
| `src/variants`, `src/evolve` | versions, breeding, what mattered |
| `src/buyers`, `src/sim-buyers` | agent buyers and synthetic humans |
| `src/creem` | products, checkouts, webhooks |
| `src/evidence` | Keenable research and the human-market verdict |
| `src/backtest` | the 19-launch backtest |
| `src/components`, `src/app` | the dashboard and API routes |
| `scripts` | experiments and checks; each result above names its script |
| `docs` | findings: launch rule, agent findings, harsh truth, synthetic humans, versions, research, prediction methods |
| `docs/pitch` | spoken pitch, demo walkthrough, guided tour, video notes, Framer site components |
| `docs/hack` | the hackathon record: plan, decision log, reviews, rubric, working protocols |
