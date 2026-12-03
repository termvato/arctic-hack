# Harsh truth: the human-market verdict
3 Dec 2026. Code: `src/evidence/` · tile: `src/components/HarshTruth.tsx` · API: `GET /api/evidence?tree_id=` ·
backtest and fit: `npx tsx scripts/harsh-truth-backtest.mts` · one idea: `npx tsx scripts/harsh-truth.mts <tree_id>`.

A prediction for human buyers that uses no agent-buyer data: research on the live web, recorded human purchases, and a
backtest that decides how much each signal is allowed to count.

## Method

1. **Research (Keenable).** Four searches per idea: how people ask for it, the same on forums, competing products, and
   their prices. Only retrieved pages count. Each item keeps its URL, source, date and a verbatim snippet; a hit
   without a URL or snippet is dropped, and so is the idea's own site. The model writes the two base queries; it never
   supplies evidence.
2. **Sentiment.** One model call classifies each snippet: wants this / has the problem but is already served /
   complains about existing options / not interested or hostile / irrelevant. It must point at a span of the snippet.
   If that span is not in the snippet word for word, the page counts as irrelevant. Fewer than 8 relevant pages:
   "not enough evidence", no class.
3. **Competitor prices.** Prices the model points at are kept only if the quoted span and the number are in the
   snippet, on a relevant page, one (the cheapest) per page. Currencies are not converted.
4. **The number: sales per 1,000 visitors.**
   - Level: 2.86% of product views end in a purchase (REES46 cosmetics shop, 1.6M views; `src/world/real.ts`), or
     Dynamic Yield's category rate when the idea names beauty (5.38%) or luxury (0.69%) [docs/RESEARCH.md, source 17].
   - Price: the recorded price response, (price / median competitor price)^-0.25, bounded to ×0.5-×2, used only with
     at least 5 competitor prices.
   - Evidence signals (four sentiment shares and the price position): a bounded adjustment (at most ×2 either way)
     whose weights come from the backtest below. **Their weight is currently zero.**
   - Range: 10th to 90th percentile of a beta with 80 pseudo-visits, the overdispersion fitted on the recorded sessions.
5. **The class** (likely weak / unclear / has a chance): the market twin's score log(price × predicted buy rate),
   built from this research with the shared prior and no agent data, exactly as in the backtest. Cut points are the
   thirds of the 19 backtested launches. No class outside half to double their price range ($1 to $49), or without
   enough evidence.

## Backtest (19 recorded launches, 1 Jul to 15 Nov 2026)

For each launch the same four searches run through Keenable Time Machine as of the day before launch; 0 pages were
dated after that day. Models are ridge regressions of the outcome rank (strength 1, not tuned), scored leave-one-out.
Rule set before looking: the signals get weight only if twin + signals beats the twin alone by 0.1.

| Predictor | Rank correlation with what happened, leave-one-out |
|---|---|
| Price alone | -0.13 |
| Sentiment and price signals alone | -0.02 |
| Market twin score | 0.43 |
| Market twin + signals | 0.16 |

In-sample, from the existing backtest: market twin 0.53, plain LLM guess 0.49, price alone 0.11.
**Result: the signals do not improve the prediction, so they get zero weight in the number.** They are still shown,
with their sources, as the reasons. The class record, with cut points taken from the other 18 launches each time:

| Called | n | Were strong | Middling | Weak |
|---|---|---|---|---|
| Likely weak | 7 | 1 | 1 | 5 |
| Unclear | 6 | 3 | 3 | 0 |
| Has a chance | 6 | 3 | 2 | 1 |

## Limits (say these)

- 19 launches: a rank correlation of 0.43 is roughly ±0.4. The market twin and a plain LLM guess are a tie.
- The level is a base rate, close to 29 per 1,000 for almost every idea. It is recorded on one cosmetics shop's product
  pages; a landing page for a new product will differ. Visitors are unknown in the backtest, so the level itself could
  not be checked there, only the ranking.
- Search returns competitors more than customers: across the 19 launches, on average 92% of relevant pages were "already served"
  and 1% "wants". Strong launches had this pattern too, so "nobody asks for it" is not by itself a no.
- Snippets are 300 characters; sentiment is one model's reading; prices mix one-off, monthly and currencies.
- The backtested launches are small digital products and tools at $1 to $49; outside that the class is withheld.
  Fixture mode shows a recorded example (a wedding budget planner), labelled as recorded.

References: REES46 Open CDP (`scripts/rees46.py`); Dynamic Yield, Brand et al., Gui and Toubia in `docs/RESEARCH.md`
(sources 1, 4, 17); Keenable Time Machine docs; launch list in `src/backtest/events.ts`.
