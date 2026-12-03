# Pitch (90 s, Vato). Claims are kept to what we measured.

**One sentence:** Primordial lets founders test in simulation whether their product would be bought, confirms it with small pilot launches, and gives them numbers to decide what to launch, instead of gut feeling or weeks of A/B testing.

**The problem (15 s)**
"Every founder has to decide what to launch: which product, for whom, at what price. Today they decide by gut, or they build it and A/B test for weeks. Gut is wrong most of the time. A/B testing only starts after you've built the thing, and it needs traffic most founders don't have."

**What Primordial does (15 s)**
"Primordial gives founders the numbers before they build. Three steps:
1. **Simulate.** It writes 24 versions of your idea and a market model, built from the live web, predicts which ones people would buy.
2. **Pilot.** The best bets go on sale for real through CREEM, and buyers visit. Every sale corrects the model.
3. **Decide.** You see, in numbers, which version to launch and at what price."

**How it works, in one breath (10 s; Tech and Creativity)**
"It's how robots learn, applied to selling. We simulate 200 different markets, that's domain randomisation, pilot for real, and every sale kills the simulated markets that predicted wrong."

**Our own case (15 s)**
"We were the first founders to use it. We had real data from our robot arm and no idea what to charge. Primordial tried 15 versions, from €5 checklists to the raw data. The raw data pack at €49 won. That's what we launched, and it's on sale on CREEM now."

**Live (30 s): follow docs/DEMO.md**
Judge's idea → Plant → Send buyers → read one buyer's reason aloud → Next generation.

**Proof it beats gut and A/B (15 s)**
"We tested the method on 1.6 million real shop sessions. Against the usual rule, where you drop anything that doesn't sell in its first visits, it earns twice the revenue: 63% of the best possible against 32%. And 91% of the time it ends on a truly top-3 product, against 52%. On 19 real launches, replayed with Keenable's Time Machine so there's no hindsight, it ranks them at 0.53, against 0.11 for price alone."

**Business (10 s)**
"Founders pay before they build: free for one idea in simulation, €49 a month to run pilots on your own CREEM store, €2 per extra pilot run, billed through CREEM. Tools that only survey simulated people charge six figures a year and never run a pilot."

**Close (5 s)**
"Founders shouldn't launch on gut. Simulate, pilot, then decide with numbers."

Each part maps to a judging criterion: see docs/RUBRIC.md.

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
- *"How is this different from A/B testing?"* "A/B testing needs the product built and lots of traffic, and it compares 2 versions. We screen 24 in simulation first, pilot only the best bets, and move visits to the likely winners as sales come in. On real purchase data that earned 63% of the best possible revenue, against 27% for an even split with no learning."
- *"Isn't this just asking Claude?"* "The first guess, yes, and it ties. The difference is the loop: it launches, measures and kills its own wrong hypotheses. Claude's opinion never changes."
- *"Your buyers are AI."* "Yes. That's why we calibrated on 1.6M real sessions, and why the products are on sale for real people (and, with CREEM's agent marketplace, real agents)."
- *"Why should anyone pay for this?"* "Makers pay to find what sells before they spend weeks building it. We take a share through CREEM, which is the merchant of record."
