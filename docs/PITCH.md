# Pitch (90 s, Vato). Claims are kept to what we measured.

**Hook (10 s)**
"Asking an AI whether your product idea is good gets you an opinion, and nothing ever corrects it. Simulators like MiroFish run thousands of AI people, and nothing checks them against reality either."

**First use case (say it early)**
"We had real data from our own robot arm and no idea what to charge for it. So we gave it to Primordial. It tried [n] prices and packagings on agent buyers, and the winner is on sale now for €[price]." *(Fill in from tree-eb5c3e8275 once it has run.)*

**What it is (15 s)**
"Primordial grows small online businesses like a tree. It writes 24 versions of an idea, a market model picks 5, they go live on CREEM, and buyers decide what survives. Every real sale corrects the model."

**Live (40 s): follow docs/DEMO.md**
Judge's idea → branch in about 10 s → Send buyers → read one reason aloud → Next generation.

**Proof (20 s): three numbers**
1. "We replayed 19 real launches with Keenable's Time Machine, which shows the web only as it was before each launch. We rank them at ρ 0.53, against 0.11 for price alone, with zero leaked pages."
2. "We calibrated on 1.6 million real shopper sessions. Real people buy about 3% of the time. LLM buyers buy 10–25x more often. That's why a simulation that never meets real sales misleads."
3. "And our products are on sale for real: [n] real sales so far." *(Only if the side bet has sales; otherwise drop this line.)*

**Close (5 s)**
"The point isn't a better first guess. It's a loop that keeps getting corrected by money."

## Do not claim
- That we predict better than an LLM: the backtest has us at 0.53 against 0.49, a tie at n = 19.
- That agent buyers are humans. Say "agent buyers on four different models".
- "Error down 69%" on the wedding tree: that tree was seeded while paid sales were capped at 12 per round, so the number is partly an artefact.
- That the error always falls: it doesn't at 15 views per generation. Show the seeded tree only if its curve falls.

## Likely judge questions
- *"Isn't this just asking Claude?"* "The first guess, yes, and it ties. The difference is the loop: it launches, measures and kills its own wrong hypotheses. Claude's opinion never changes."
- *"Your buyers are AI."* "Yes. That's why we calibrated on 1.6M real sessions, and why the products are on sale for real people (and, with CREEM's agent marketplace, real agents)."
- *"Why should anyone pay for this?"* "Makers pay to find what sells before they spend weeks building it. We take a share through CREEM, which is the merchant of record."
