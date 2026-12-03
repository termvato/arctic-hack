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
"Our launch rule earns $1,222 against $1,026 for an A/B test tuned in hindsight, from the same 2,000 visits; 19% to 24% more on all three recorded datasets. It ends on a truly top-3 product 85-89% of the time against 34-74%. That is on recorded purchases from two real shops, 1.6 million sessions in one of them, with simulated visits at the recorded purchase rates. The rule is standard Thompson sampling, and you don't have to build anything first. And on 19 real launches, replayed blind with Keenable's Time Machine, our first guess ranks them at 0.53 against 0.11 for price alone."

**Business (10 s)**
"In the demo, you pick the idea and the price. Primordial shows what it would launch, and the revenue result. Our first customer is us: our robot data is on sale on CREEM at €49, with no sales yet."

**Close (5 s)**
"Founders shouldn't launch on gut. Simulate, pilot, decide. Let sales select."

Each part maps to a judging criterion: see docs/RUBRIC.md.

## Do not claim
- "2.2x", "1.6x", "twice the revenue" or any multiple against random. Withdrawn 3 Dec 16:10: the 2.2x came mostly from our rule seeing prices when the random baseline did not.
- "Beats A/B testing on revenue" without its caveats. Wherever we claim it, keep these visible: it is Thompson sampling with posterior sharpening and a pooled prior, a standard method, not our invention; the sharpening constant was tuned on cosmetics Oct only, Nov is a clean hold-out, the second shop is not fully blind; visits are simulated at recorded purchase rates (REES46); the live app's rule is close to but not identical to the tested rule (it keeps 2-5 versions live, at least one visit each, rounds of 16-20 visits). Numbers: docs/LAUNCH_RULE.md.
- The revenue result as "points" or with "% of best possible" as the headline. Quote dollars from the same 2,000 visits.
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
- *"How is this different from A/B testing?"* "An A/B test needs the product built and enough traffic, and it needs tuning. On recorded purchases our rule earns $1,222 against $1,026 for an A/B test tuned in hindsight, from the same 2,000 visits, 19% to 24% more on all three datasets, and ends on a truly top-3 product 85-89% of the time against 34-74%. It is Thompson sampling with sharpening and a pooled prior, a standard method, not ours; the constant was tuned on one month and held out on the others. And it starts before anything is built."
- *"Isn't this just asking ChatGPT?"* "On the first guess we tie it, 0.53 against 0.49. What we add is the pilot loop: sales correct the market twin."
- *"Your policy sees prices. What about a price-aware baseline?"* "From the same 2,000 visits on the cosmetics shop, launching the 5 most expensive and never learning earns $666, a tuned A/B test $1,026, and our rule $1,222. The order is the same on the other two datasets." (All from `scripts/policy-test-fast.py`, 3,000 trials; visits simulated at recorded purchase rates.)
- *"Who visits a paying founder's pilot?"* "Today, an agent panel in test mode. Then the winner goes live on the founder's own CREEM store. Sending real traffic to pilots is not built."
- *"Why not launch all 24?"* "Visits are the scarce thing. The market twin launches the fewest versions it needs to be 90% sure the best one is among them."
- *"Where is Verda?"* "Three of our four buyer models, DeepSeek, Kimi and GLM, run on Verda's inference API, and so does the simulated crowd."
