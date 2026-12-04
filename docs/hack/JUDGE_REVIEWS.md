# Judge reviews (role-played by review agents, 3 Dec about 15:50 EET). Read-only reviews of the repo and screenshots.

## CREEM (CTO + ops): Tech 15, Integration 12, Business 9, Creativity 16, Demo 15
Fixes, most valuable first:
1. Make the €49/month plan a real CREEM subscription product and show its checkout link in README and pitch ("billed through CREEM" is only words).
2. Say who visits a paying founder's pilot: "agent panel in test mode first, then the winner goes live on your store with the file attached". Show the SO-101 live page and file delivery for 5 s.
3. Relabel "real sales" as "test-mode orders" and "2,000 real visits" as "replayed visits" on the dashboard and README.
Stage questions: "Pilot products have no file: if a real person pays, what do they get, who eats the refund?" (not answered; `launch()` creates name, description and price only). "How do you run on my merchant's store with their key, and where is your cut?" (pitch says both €49/month and "we take a share"; neither is built).
Overclaims quoted: "go on sale for real through CREEM" (pilots are test mode); "same 2,000 real visits" (simulated draws at real rates); "our dataset is listed on CREEM's agent marketplace" (not yet); "86% of robotics agents buying at €49" (same 86% at €9 and €19 means no price signal); "We take a share through CREEM" (no split configured). Ops risk: 5 auto-written fileless products per idea looks like spam to CREEM review. Code: webhook signature check is skipped when CREEM_WEBHOOK_SECRET is unset.

## Investors (Project A, Transition, scout): about 71/100: Tech 16, Integration 16, Business 10, Creativity 15, Demo 14
- Demo: hero showed 17.3 predicted against 33 real with error rising (0.11 → 0.01 → 0.16), and "On sale now" all 0 sold. Seed a tree whose error falls, or lead with the "Can you beat it?" challenge (their pick for best demo).
- Make numbers agree everywhere; call "gut" "no testing".
- One business line on screen: who pays (makers already selling on CREEM), €49 a month; delete the "share" answer.
- Strongest objection: a founder without traffic can't pilot either, and pilot buyers are agents. Answer: simulation only picks what to pilot; the launch rule is what we proved on real shoppers.
- Stage questions: "Has a human paid?" (No; loop buyers are agents in test mode, the rule is validated on recorded human purchases, the dataset is live at €49 with no sales yet.) "Why not ask ChatGPT?" (First guess ties, 0.53 against 0.49; we sell the loop that pilots and corrects itself.)
- SO-101: keep as the 15-second own-customer example; "how robots learn, applied to selling" is the hook for Transition.
- Suggested opening: "Every founder guesses what to launch, for whom, at what price. A/B testing only starts after you've built it, and needs traffic you don't have. Primordial writes 24 versions of your idea, screens them in 200 simulated markets, and puts the best bets on sale through CREEM. Every sale corrects the model."

## Verda inference engineers: Tech 14, Integration 13, Business 10, Creativity 15, Demo 14
They ran a scratch copy of our test with extra baselines (300 trials, October data). **Their findings change our headline numbers.**
1. **Price leak** (`scripts/policy-test-rees46.py`): our rule ranks by price × draw, while the baselines launch 5 at random. "Launch the 5 most expensive, never learn" earns 44–46% of the best possible, against 27% for random and 51–59% for ours. The honest margin is about 1.1–1.3x, not 2.2x.
2. **A tuned A/B test beats us on revenue at 2,000 visits:** explore-then-commit gets 61–65% against our 59% (100 visits × 20 rounds). We win only with fewer visits (51% vs 46% at 400 visits) and on the final pick (89% vs 58–78% truly top 3). The PITCH answer "27% for an even split" is wrong.
3. **The tested rule is not the app's rule:** the script uses top-m by wins, a flat pooled prior and an even split; `src/world/index.ts` pickLive uses a greedy slot, q(1−q) + BALD, the twin prior and a type cap.
4. **"X% sure"** (`src/components/Decision.tsx`): flat Beta(1,1), only versions with ≥ 3 visits, visits treated as independent although the model's own κ = 30 says they are not; twins ignored. Overconfident on 9 of 20 agent buys.
5. **"Replay the same 2,000 real visits"** (Challenge, Results): these are random draws at real conversion rates, not replayed sessions.
6. Final-pick scoring runs over all 24, so the random rule's "pick" is an unvisited product 67% of the time (does not change the order).
7. Verda path (`src/llm/index.ts`): no retry or JSON mode; failures fall back to Claude silently.
Fixes: add the "5 most expensive" and A/B rows and restate the headline as "best final pick; revenue close to a tuned A/B test"; relabel "X% sure" or apply κ; say "simulated visits at real conversion rates"; show "3 of 4 buyer models served by Verda" on the Agent buyers card with per-engine latency and buy rate from data/llm_usage.jsonl, plus a README line (the README never mentions Verda).
Stage questions: "Your policy sees prices and the baselines don't: what is the gain against a price-aware baseline or a real A/B test?" "Do the four models disagree on what to buy, and what happens when our endpoint is slow or down?"
Their scratch script: scratchpad/judgecheck/t.py (session scratchpad).
