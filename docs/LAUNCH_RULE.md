# Launch rule against a tuned A/B test (3 Dec)

Question: can the launch rule beat a tuned A/B test on revenue on all three recorded-purchase datasets?
Answer: yes, with two standard changes to Thompson sampling. Nothing here is our invention.

Test: `python3 -I scripts/policy-test-rees46.py 100 20 300 <products.json>` (2,000 simulated visits at recorded
conversion rates, 24 products per trial, 300 trials). Revenue is % of the best possible; top 3 = final pick truly in the top 3.

## Final result (quote these)

`python3 -I scripts/policy-test-fast.py 100 20 3000 --write` (numpy port, 3,000 trials, 2,000 visits = 20 rounds of
100; writes `src/components/raceData.ts`). Visits are simulated at recorded purchase rates (REES46).

Average revenue from the same 2,000 visits, and how often the final pick is truly top 3:

| Dataset | Primordial's rule | A/B test, tuned in hindsight | 5 most expensive, never learn | At random | Best possible |
|---|---|---|---|---|---|
| Cosmetics shop, Oct 2019 | **$1,222** (85%) | $1,026 (67%) | $666 (72%) | $425 (48%) | $1,583 |
| Cosmetics shop, Nov 2019 (hold-out) | **$1,438** (89%) | $1,165 (74%) | $762 (79%) | $462 (54%) | $1,804 |
| Second shop, multi-category | **$10,663** (85%) | $8,630 (34%) | $4,912 (55%) | $2,833 (30%) | $15,447 |

In words: our launch rule earns $1,222 against $1,026 for an A/B test tuned in hindsight, from the same 2,000 visits;
19% to 24% more on all three recorded datasets (19%, 23%, 24%). It ends on a truly top-3 product 85-89% of the time against 34-74%.

Supporting detail, as % of the best possible revenue / top-3 %, with the margin over the best A/B test in percent of
the best possible (paired bootstrap standard error):

| Dataset | Best A/B test, tuned in hindsight | Our rule (thompson_pooled_sharp) | Margin (standard error) |
|---|---|---|---|
| Cosmetics shop, Oct 2019 | 64.8 / 67 | 77.2 / 85 | +12.4 (0.7) |
| Cosmetics shop, Nov 2019 (hold-out) | 64.6 / 74 | 79.7 / 89 | +15.1 (0.8) |
| Second shop, multi-category | 55.9 / 34 | 69.0 / 85 | +13.2 (1.0) |

Caveats that go with the claim wherever it is made:
- It is Thompson sampling with posterior sharpening and a pooled prior, a standard method, not our invention.
- The sharpening constant was tuned on cosmetics Oct only. Nov is a clean hold-out; the second shop is not fully blind (below).
- Visits are simulated at recorded purchase rates (REES46), not replayed sessions.
- The live app's rule is close to but not identical to the tested rule: it keeps 2-5 versions live, at least one visit
  each, in rounds of 16-20 visits.

## Results (the script, 300 trials)

| Rule | Cosmetics Oct | Cosmetics Nov | Second shop |
|---|---|---|---|
| Best A/B test (tuned in hindsight) | 64.7 / 66 (ab_20) | 68.1 / 75 (ab_20) | 57.7 / 29 (ab_30) |
| top_price (5 most expensive, never learn) | 42.8 / 72 | 41.7 / 77 | 32.6 / 59 |
| thompson (old: 2-5 live, even split) | 58.8 / 89 | 58.7 / 91 | 41.3 / 78 |
| thompson_prop | 67.6 / 88 | 70.8 / 90 | 49.2 / 82 |
| thompson_sharp | 75.2 / 84 | 79.4 / 89 | 60.7 / 83 |
| **thompson_pooled_sharp** | **75.4 / 86** | **78.0 / 86** | **64.0 / 84** |

Cells are revenue % / top-3 %. Existing lines reproduce the earlier numbers exactly (same seeds).

Earlier check with 3,000 trials (a scratch numpy port of the same loop, same product pools, different visit noise;
superseded by the final result above, kept for the thompson_prop and thompson_sharp rows):

| | Cosmetics Oct | Cosmetics Nov | Second shop |
|---|---|---|---|
| Best A/B | 64.8 | 65.5 | 54.8 |
| thompson_prop | 69.5 | 72.9 | 54.0 |
| thompson_sharp | 76.7 | 80.0 | 62.8 |
| thompson_pooled_sharp | 76.7 (+11.9, se 0.7) | 79.8 (+14.3, se 0.8) | 69.1 (+14.3, se 1.3) |

At 300 trials the second-shop margin (+6.3) is only about 1.5 standard errors (se about 4), so quote the 3,000-trial
figure for "is it a real win". The 300-trial A/B figure of 57.7 on the second shop is on the lucky side (54.8 at 3,000).

With few visits (400 = 40 x 10, 3,000 trials, nothing retuned): 60.7 / 64.0 / 47.0 against best A/B 42.8 / 42.3 / 33.0.

## Why the old rule lost on the second shop

Two causes, both measured (1,500 trials):

1. **Thompson sampling explores too much for a 2,000-visit budget.** On the second shop the rule already knew a
   top-3 product 80% of the time (A/B: 31%) but kept spending visits elsewhere: in the last round only 32 of 100 visits
   were on the true best, and 36 were still on products more expensive than the best (65 of the first 100).
   A/B is cruder but puts every visit on one product after round 4. This is the main cause; it also held back the
   cosmetics numbers.
2. **The prior was wrong for that shop.** Every product starts at 2.86% conversion (fitted on cosmetics). The second
   shop's products average 1.1% and 38% never sold at all, while prices within one trial span much more
   (max / median 4.3 against 3.0). Draws are multiplied by price, so an expensive product that never sells keeps
   looking good: with the prior worth 80 visits it takes 80 visits without a sale just to halve its estimate.

Leads that turned out not to matter: updating after every visit instead of every 100 (Oct 69.9 against 69.1, second
shop 52.9 against 52.0, within noise); a price-elasticity prior (-0.25 or -0.5: no gain on any set).

## What changed (scripts/policy-test-rees46.py only)

- `top_price`: launch the 5 most expensive, even split, never learn.
- `thompson_sharp`: thompson_prop with **posterior reshaping** (Chapelle and Li, "An Empirical Evaluation of Thompson
  Sampling", 2011): both Beta parameters are multiplied by `SHARP = 4` (their alpha = 0.25), so draws are tighter and
  fewer visits go to exploring.
- `thompson_pooled_sharp`: the same, plus an **empirical-Bayes prior mean** (partial pooling): the prior mean is the
  trial's own pooled rate so far, `(M0*KH + all sales) / (KH + all visits)`, `KH = 80`, instead of the fixed 2.86%.
  Its final pick uses the same pooled prior. Inputs: prices and its own observed sales, nothing else.
- Old policies and their output lines are unchanged apart from a wider name column.

## What was tuned on what

- `SHARP`: tuned on cosmetics Oct only, grid 1, 2, 3, 4, 6, 8, 12 at 3,000 trials. Oct revenue is flat from 4 to 12
  (76.7, 77.6 at 8, 76.5 at 12; se 0.7). We took 4, the smallest value on the flat part, because it keeps the final
  pick best. The Oct maximum is 8.
- `KH = 80`: set equal to K0, not tuned. `M0`, `K0`: unchanged, fitted on cosmetics Oct earlier.
- Cosmetics Nov and the second shop are held out for the constants.
- **Not fully blind:** the idea of pooling came from diagnosing the second shop, and during exploration we saw
  second-shop results for SHARP 2, 4, 8, 16 (it would have preferred 8: 69.6 against 68.0 at 1,500 trials). The
  constant was still chosen from Oct. Pooling does nothing on cosmetics (within noise) and adds about 6% of the best possible revenue on
  the second shop; sharpening alone already beats A/B there (62.8 against 54.8).
- A/B stays tuned in hindsight per dataset (best of 10/20/30/50%), which favours A/B.

## Limits and things not verified

- Visits are simulated draws at recorded conversion rates, not replayed sessions; rates are assumed constant.
- Sharpening trades exploration for revenue. Tested at 400 and 2,000 visits only; with far more visits a sharpened
  rule can settle on a wrong product. Top-3 on cosmetics drops a little (88-90% to 86%).
- The pooled rate is computed from the products the rule chose to visit, so it leans high later in a trial. Not corrected.
- The effect of 400 draws per round was not tested.
- The numpy port (`scripts/policy-test-fast.py`) agrees with the script within noise but is not bit-identical (different
  random generator). To reproduce with the pure-Python script, pass 3000 as the trials argument (slow).
- The script's rule is still not the app's `pickLive` (src/world/index.ts): the app keeps 2-5 versions live, at least
  one visit each, in rounds of 16-20 visits.
