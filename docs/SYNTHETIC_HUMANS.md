# Synthetic humans: the panel behind "Human market: modelled"
3 Dec 2026. Code: `src/sim-buyers/{humans,humanMath,panel}.ts`, `/api/humans`, `src/components/Humans.tsx`. Check:
`npx tsx scripts/synthetic-humans-check.mts 150`. One idea: `npx tsx scripts/synthetic-humans.mts <tree_id>`.

## Method
1. **People, not agents.** 120 synthetic people per shelf, sampled with a seed. Each has an age band, income band,
   country, what they already own for this job, and how they shop. 60% belong to one of the idea's human buyer types
   (by share, with that type's budget); 40% are not in the market at all (curious, browsing, lost). Backstory
   conditioning follows Argyle et al. 2023 [RESEARCH.md source 3].
2. **Unblinded price test.** Every person is told the shop is testing prices and that the price shown was assigned at
   random, so it says nothing about quality or other shops (Gui and Toubia 2023 [4]).
3. **Free text, then mapping.** The person answers in their own words. A second call maps the text to buy / consider /
   pass and must quote the words that show it (Maier et al. 2025 [6]); 99.6% of quoted spans are in the answer word
   for word. "Buy" with no product on a shelf of several counts as "consider".
4. **Shuffled shelf.** Versions are shown in a per-person random order, position logged (ACES 2025 [7]).
5. **One engine** (`claude-haiku-5-5`): price response has to be measured per model (PriceBench [9]).
6. **Calibration.** Synthetic buy rate -> human buy rate by one shift in log-odds, fitted by maximum likelihood on
   recorded purchases. The prompt never states a conversion rate.

Buyer types, shares and budgets: the idea's Keenable research. Everything else about a person is **assumed** (no source).

## The sim-to-real check
Recorded data: `src/components/sameItem.ts`, five products a real store (REES46 multi-category, Oct 2019) sold at five
prices each, n = sessions that viewed the product at that price, k = sessions that bought it. For each product the same
150 synthetic people saw the product page at each of the 5 prices: 3,745 synthetic humans, about 7,500 model calls.

| Product | Synthetic buy rate (n = 750) | Recorded buy rate (sessions) | Held out: predicted vs recorded | Price-response rank correlation |
|---|---|---|---|---|
| LG washing machine | 4.1% | 4.4% (12,606) | 3.1% vs 4.4% (×0.71) | 0.67 |
| Xiaomi smartphone | 1.7% | 1.7% (18,479) | 1.6% vs 1.7% (×0.95) | 0.22 |
| Samsung tablet | 6.4% | 5.4% (8,060) | 5.1% vs 5.4% (×0.95) | 0.10 |
| LG TV | 3.6% | 4.2% (6,248) | 2.6% vs 4.2% (×0.63) | 0.32 |
| Redmond kettle | 8.7% | 4.6% (7,720) | 9.0% vs 4.6% (×1.98) | 0.30 |

- **Level transfers.** Before any calibration the panel buys 1.7-8.7% where real shoppers bought 1.7-5.4%. "Held out"
  fits the shift on the other four products and predicts this one: median ×0.95, worst ×1.98 (the cheap kettle, which
  the panel over-buys). Fitted shift on all five: −0.32 log-odds (spread across products 0.37).
- **Shape does not transfer reliably.** The rank correlation between synthetic and recorded buy rates over the five
  prices is positive for all five products but weak (median 0.30), and for revenue per visitor it is 0.0-0.3 with one
  negative. With 2-18 buys per price the synthetic counts are too noisy to order prices 3-25% apart, and the recorded
  side is not a controlled test either (each price ran on different days).
- 184 of 3,745 bought (4.9%); 2,454 said "consider". Agent buyers buy 22-86% of visits.

## How much it counts (the prior)
Synthetic humans shape the starting prediction for the human market; they are never evidence. In `humanMarket()` the
calibrated result for a version is a prior worth **3.1 visits**. The pilot's ranking (agent orders rescaled to the
recorded human level, `realRate`) counts with its own number of visits, so it outweighs the prior after the first
round (4 visits per version). Weight = cap × level × shape = 20 × 0.52 × 0.30:
- cap 20: the app's existing ceiling for simulated evidence (`KAPPA0_CAP`, `src/world`);
- level 0.52: held-out products are predicted within ×1.40 (median); 1 = exact, 0 = off by ×2 or more;
- shape 0.30: the median rank correlation above (floored at 0.05).
Re-running the check rewrites `humans.calibration.json`; the tile prints the weight and this reason.
There is one shared market twin in the code, corrected by agent orders. The prior does **not** enter it: it feeds only
the "Human market: modelled" line on the Launch card. Synthetic humans are never written as sales, exposures, orders
or revenue (`data/humans_<tree>.json` only).

## In the app
- Launch card: "about N in 1,000 visitors (range) · synthetic humans, calibrated to recorded shop data · worth 3.1 visits".
- Tile: one dot per synthetic person (bought / considering / left; ring = not in the market), three verbatim answers
  with their backstory, per-version estimate with range. Runs once per shelf (versions on sale plus the Launch card's leader) in live mode: about 240 calls, 1 min.
- Fixture mode shows a recorded run for the SO-101 dataset idea, labelled as recorded: 0 of 119 bought at €24-56
  (their budgets: €2-73, median €12). Agent buyers bought the dataset pack 70-86% of the time at €9-79.

## Limits
- Five products, one store, one month, consumer goods at $26-406: nothing here checks digital products or services.
- The check is one product page per person; the app shows a shelf of versions, where buys split. Same shift, untested.
- Per-version counts in the app are small (0-5 buys of 120): wide ranges, versions rarely separate.
- Budgets come from the idea's buyer types; if those are wrong, the panel is wrong the same way.
- One model. Published tests find LLM personas overstate willingness to pay [5]; ours matched this store only.
