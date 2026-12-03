# Pitch (90 s, Vato). Claims are kept to what we measured.

**Headline:** Evolutionary founding. Your idea mutates into 24 versions. The market selects. Survivors breed the next generation.

**One sentence:** Primordial lets founders test in simulation whether their product would be bought, confirms it with small pilot launches, and gives them numbers to decide what to launch, before they have built anything.

**The problem (15 s)**
"Every founder has to decide what to launch: which product, for whom, at what price. Today they decide by gut, or they build it and A/B test for weeks. Gut is wrong most of the time. A/B testing only starts after you've built the thing, and it needs traffic most founders don't have."

**What Primordial does (15 s)**
"Primordial is evolutionary founding, before you build. Three steps:
1. **Simulate.** Your idea mutates into 24 versions. A market twin built from the live web predicts which would sell.
2. **Pilot.** The best bets go on sale for real through CREEM. Sales, not our opinion, are the fitness function.
3. **Decide.** You see, in numbers, which version to launch and at what price."

**How it works, in one breath (10 s; Tech and Creativity)**
"It's how robots learn, applied to selling. The market twin is 200 candidate demand curves: domain randomisation. We pilot for real; every sale reweights the curves and kills the wrong ones."

**Our own case (15 s)**
"We were the first founders to use it. We had real data from our robot arm and no idea what to sell or what to charge. Primordial mutated it into 15 versions for agent buyers, from €5 checklists to the raw data. The raw data pack at €49 earned the most per visit. That's what we launched, and it's on sale on CREEM now."

**Live (30 s): follow docs/DEMO.md**
Judge's idea → Plant → Send buyers → read one buyer's reason aloud → Next generation.

**Proof (15 s)**
"We tested the launch rule on recorded purchases from two real shops, 1.6 million sessions in one of them. After 2,000 visits it ends on a truly top-3 product about 9 times in 10 on the first shop and 8 in 10 on the second. A carefully tuned A/B test manages 7 in 10 and 3 in 10. The A/B test earns a bit more revenue along the way; ours finds the right product, and you don't have to build anything first. And on 19 real launches, replayed blind with Keenable's Time Machine, our first guess ranks them at 0.53 against 0.11 for price alone."

**Business (10 s)**
"Founders pay before they build. The plan is €49 a month for pilots on your own CREEM store. That price is our starting point, not something we have tested yet. Our first customer is us: our robot data is on sale on CREEM at the price the tool picked."

**Close (5 s)**
"Founders shouldn't launch on gut. Simulate, pilot, decide. Let sales select."

Each part maps to a judging criterion: see docs/RUBRIC.md.

## Do not claim
- "2.2x", "1.6x", "twice the revenue" or "beats A/B testing on revenue". Withdrawn 3 Dec 16:10: the 2.2x came mostly from our rule seeing prices when the random baseline did not, and a tuned A/B test earns more revenue than we do at 2,000 visits (65% against 59% of the best possible; 57% against 41% on the second shop).
- A "usual rule". The "drop at 0 sales in 3 visits" rule was our own old rule.
- That we invented the launch rule. It is Thompson sampling, a standard method.
- "Real visits" or "real sales" for the demo. The demo has agent buyers and CREEM test-mode orders. The recorded-data test simulates visits at real conversion rates.
- That €49 is a validated price for the robot data. Agents bought equally often from €9 to €49.
- That the dataset is listed on CREEM's agent marketplace, until it is.
- "We take a share through CREEM". Nothing like that is built.
- That we predict better than an LLM on the first guess: 0.53 against 0.49, a tie at n = 19.
- That agent buyers are humans. Say "agent buyers on four different models".
- Real-money sales: none yet.
- A "world model". It is 200 candidate demand curves reweighted by sales; say "market twin".

## Likely judge questions
- *"Has a human paid?"* "No. The buyers in the loop are agents, in CREEM test mode. The launch rule is tested on recorded human purchases. Our dataset is live at €49 with no sales yet."
- *"How is this different from A/B testing?"* "An A/B test needs the product built and enough traffic, and it needs tuning. Tuned well, it earns slightly more revenue than our rule. Ours ends on the right product more often, 9 in 10 against 7 in 10, and it starts before anything is built."
- *"Isn't this just asking ChatGPT?"* "On the first guess we tie it, 0.53 against 0.49. What we add is the pilot loop: sales correct the market twin."
- *"Your policy sees prices. What about a price-aware baseline?"* "Launching the 5 most expensive and never learning gets 44 to 46% of the best possible revenue; we get 51 to 59%. Against a tuned A/B test we are behind on revenue and ahead on picking the right product." (44 to 46% is from the review agent's scratch run, not yet in our script.)
- *"Who visits a paying founder's pilot?"* "Today, an agent panel in test mode. Then the winner goes live on the founder's own CREEM store. Sending real traffic to pilots is not built."
- *"Why not launch all 24?"* "Visits are the scarce thing. The market twin launches the fewest versions it needs to be 90% sure the best one is among them."
- *"Where is Verda?"* "Three of our four buyer models, DeepSeek, Kimi and GLM, run on Verda's inference API, and so does the simulated crowd."
