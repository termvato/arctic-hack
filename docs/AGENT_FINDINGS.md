# What our agent buyers actually did, per model

3 Dec 2026. Source: `data/agent_buyers.json` (1,004 logged visits; 29 `error:` rows and 96 early rows without an
engine dropped, leaving 879) and `scripts/price-test.mts`. Rates are `bought/visits rate [95% Wilson interval]`.
"Bought" is the agent's decision; 353 of those went through CREEM test-mode checkout. No humans, no real money.

## Verdict
**Partly.** Models do differ, and three differences are too large to be chance. But visits were not paired: each visit
drew a random persona, so models saw different mixes. And price barely moves any model in the ranges we ran.
One paired run would settle it (last section).

## 1. Buy rate per model

| Idea (visits) | Claude | DeepSeek | GLM | Kimi |
|---|---|---|---|---|
| All ideas (879) | 113/253 45% [39-51] | 101/210 48% [41-55] | 109/225 48% [42-55] | 66/191 35% [28-42] |
| SO-101 servo data (413) | 40/120 33% [26-42] | 27/98 28% [20-37] | 40/105 38% [29-48] | 17/90 19% [12-28] |
| Refurbished iPhone 13 (115) | 19/36 53% [37-68] | 18/25 72% [52-86] | 22/29 76% [58-88] | 20/25 80% [61-91] |
| Wedding planner (168) | 34/45 76% | 34/45 76% | 33/45 73% | 19/33 58% |

Kimi buys least overall (66/191 against 323/688 for the other three, Fisher p = 0.002). Part of that is persona mix:
Kimi drew more agent-framed personas (61 of its 191 visits), which almost never buy (section 4).

**Human-framed personas only** (removes most of that confound):

| Idea | Claude | DeepSeek | GLM | Kimi |
|---|---|---|---|---|
| SO-101 servo data (301) | 40/95 42% [33-52] | 26/67 39% [28-51] | 40/84 48% [37-58] | 17/55 31% [20-44] |
| Refurbished iPhone 13 (95) | 19/27 70% [52-84] | 18/22 82% [61-93] | 22/25 88% [70-96] | 20/21 95% [77-99] |

Here the overall gaps are **noise** (Kimi against the rest on SO-101: p = 0.13; Claude against the rest on iPhone: p = 0.06).

## 2. Where models really differ: same persona, same idea (SO-101)

| Persona | Claude | DeepSeek | GLM | Kimi | Real? |
|---|---|---|---|---|---|
| Hobbyist SO-101 builder | 2/36 6% | 8/24 33% | 13/33 39% | 8/18 44% | Yes: Claude against the rest p = 0.0002 |
| Robotics research student | 23/38 61% | 10/24 42% | 14/27 52% | 4/22 18% | Yes: Claude against Kimi p = 0.003 |
| Startup robotics engineer | 15/21 71% | 8/19 42% | 13/24 54% | 5/15 33% | Weak: Claude against Kimi p = 0.04 |

Claude plays a hobbyist as someone who will not pay for lab-grade data; the other three buy a third of the time.
Kimi plays a student as someone who will not pay; Claude buys 6 times in 10.

Cheapest listings, under €10 (human-framed): Claude 9/15 and DeepSeek 8/10 buy; GLM 2/8 and Kimi 1/6 mostly do not
(17/25 against 3/14, p = 0.008). Small n, and the under-€10 listings are different products from the dearer ones.

## 3. Price response

| | Claude | DeepSeek | GLM | Kimi |
|---|---|---|---|---|
| SO-101, under €20 → €35 and over | 17/38 → 15/47 | 13/36 → 8/35 | 14/37 → 13/39 | 7/34 → 6/33 |
| iPhone 13, €160 → €200 (all personas) | 10/13 → 8/21 | 8/10 → 8/13 | 9/12 → 10/13 | 10/13 → 9/11 |

- **No model stops buying as the price rises** in the ranges tested (SO-101 €3-56: every p > 0.26). Different prices
  were different listings, so this is not a clean price test.
- Only signal: Claude buys the iPhone less at €200 than at €160 (p = 0.04; fades to 9/11 → 8/13 for human-framed).
- Clean price test, same SO-101 listing, 4 models pooled, agent-with-a-task roles: €9 18/21, €19 18/21, €29 14/20,
  €49 18/21, €79 14/20. Flat. Revenue per visit peaks at the top price tested (€55.30 at €79). Not logged per model.
- Revenue per visit peaks at the highest price band for every model on SO-101 (pooled €12.1 at €35-60), and on the
  iPhone at €160 for Claude and DeepSeek (€120, €128) and €200 for GLM and Kimi (€154, €164).

## 4. Would the launch decision differ by model?

- **SO-101, version** (5 visits per model per version): the €49 trajectory pack is best for Claude (2/5), DeepSeek
  (3/5) and GLM (4/5). Kimi bought it 0/5 and its best was the €26 checklist (2/5). At n = 5 this is a hint only.
  At the €49 price point across versions: Claude 5/19, DeepSeek 7/16, GLM 7/17, Kimi 1/15 (Kimi against rest p = 0.03).
- **iPhone, price**: €160 for Claude and DeepSeek, €200 for GLM and Kimi. Intervals overlap; a hint only.
- **Buyer framing matters more than the model.** Personas framed as AI agents bought 12/202 (6% [3-10]); human-framed
  personas 377/677 (56% [52-59]). On SO-101: 1/112 against 123/301. This is an artefact, not a market fact: our
  agent personas are handed an unrelated task ("wire up payments for a SaaS") and correctly refuse. When the agent's
  task matches the listing (price test above) they buy 70-86%.

## 5. Why they refuse

Grouped by keyword, so counts are rough. The reasons are the same kind for every model; the mix differs.

| Model (refusals) | 1st | 2nd | 3rd |
|---|---|---|---|
| Claude (140) | no use for it now, 43 | price too steep, 35 | can do it myself, 33 |
| DeepSeek (109) | no use for it now, 61 | can do it myself, 24 | price too steep, 15 |
| GLM (116) | can do it myself, 49 | no use for it now, 40 | price too steep, 14 |
| Kimi (125) | no use for it now, 62 | price too steep, 31 | can do it myself, 15 |

- Claude: "I build SO-101 arms but I'm not running a simulation right now... €26 is too much for someth[ing]..."
- DeepSeek: "I'd rather generate my own STS3215 trajectories than pay €39 for data I can't verify fits my... setup."
- GLM: "I can compute RMSE and lag myself in a script..."
- Kimi: "I don't have a sim-to-real transfer planned for this week, so I can't justify buying the checklist yet."

## What we can say today, and the run that settles it

- Can say: "On the same listing, models disagree about who buys. Claude-as-hobbyist bought 2 of 36; the other three
  bought 29 of 75." And: "None of the four models was put off by price up to €79 on our dataset."
- Cannot say yet: that the best version or price differs by model. The evidence is n = 5 to 20 per cell.
- **Settling run (paired):** 3 listings (SO-101 pack, one PDF, the iPhone) × 5 prices each (0.25×, 0.5×, 1×, 2×, 4× the
  current price) × 4 models × the same 10 task-matched agent roles × 3 repeats = 1,800 decisions, 30 per model per
  price per listing, every model seeing identical prompts. Log the engine. Decisions only (no checkout): a few minutes.
  It answers: does any model have a price ceiling, and does the revenue-best price differ by model.
