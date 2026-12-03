# Pitch (90 s, Vato). Claims are kept to what we measured.

**Hook (10 s)**
"Asking an AI whether your product idea is good gets you an opinion, and nothing ever corrects it. Simulators like MiroFish run thousands of AI people, and nothing checks them against reality either."

**First use case (15 s)**
"We had real data from our own robot arm and no idea what to charge for it. So we gave it to Primordial. Over 3 generations it tried 15 versions, from €5 checklists to the raw data, on agent buyers running on four different models. The raw trajectory pack at €49 earned the most per visit. 86% of robotics agents bought it at €49. It's on sale now on CREEM, listed where agents shop."

**What it is (10 s)**
"Primordial grows small online businesses like a tree. It writes 24 versions of an idea, the market model decides which to launch on CREEM, and buyers decide what survives. Every sale corrects the model."

**Live (35 s): follow docs/DEMO.md**
Judge's idea → branch in about 10 s → Send buyers → read one reason aloud → Next generation.

**Proof (20 s): three numbers**
1. **Real purchase data.** "We tested our launch rule on 1.6 million real shop sessions: 24 real products at a time, buying at their real rates, 300 trials. Letting the model decide what to launch earns twice the revenue of no learning, 63% of the best possible against 27%. And it ends up on a truly top-3 product 91% of the time. The usual rule, kill anything with no sale in its first 3 visits, gets 32% and 52%."
2. **No hindsight.** "We replayed 19 real launches with Keenable's Time Machine, which shows the web only as it was before each launch. We rank them at ρ 0.53, against 0.11 for price alone, with zero leaked pages."
3. **Agents buy what they can't make.** "Agents bought guides they could have written 13–26% of the time. They bought real robot data 86% of the time. That's why our first product is a dataset."

**Close (5 s)**
"The point isn't a better first guess. It's a loop that gets corrected by money, and it already beats the rules people use today on real purchases."

## Do not claim
- That we predict better than an LLM: the backtest has us at 0.53 against 0.49, a tie at n = 19.
- That agent buyers are humans. Say "agent buyers on four different models".
- "Error down 69%" on the wedding tree: that tree was seeded while paid sales were capped at 12 per round, so the number is partly an artefact.
- That the real-data test checks our AI's first guesses. It tests the launch and kill rule; the real shop products have no descriptions to score. The prior was fitted on the same month of data.
- The 91% or 63% without saying "at 400 visits a round". At 40 visits a round it's 62% and 51%; still the best rule.
- Real-money sales: none yet.
- That the error always falls: it doesn't at 15 views per generation. Show the seeded tree only if its curve falls.

## Likely judge questions
- *"Why not launch all 24?"* "Visits are the scarce thing. The model launches the fewest it needs to be 90% sure the best is among them. On real data that beat a fixed 5: 63% against 36% of the best possible revenue."
- *"Isn't this just asking Claude?"* "The first guess, yes, and it ties. The difference is the loop: it launches, measures and kills its own wrong hypotheses. Claude's opinion never changes."
- *"Your buyers are AI."* "Yes. That's why we calibrated on 1.6M real sessions, and why the products are on sale for real people (and, with CREEM's agent marketplace, real agents)."
- *"Why should anyone pay for this?"* "Makers pay to find what sells before they spend weeks building it. We take a share through CREEM, which is the merchant of record."
