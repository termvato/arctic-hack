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

## Verda engineers: still running when this was written.
