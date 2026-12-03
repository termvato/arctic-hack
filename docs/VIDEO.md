# VIDEO: the 2-minute submission video, shot by shot

Every claim comes from docs/PITCH.md or is readable from the code. Numbers from the pitch are marked [NUMBER FROM PITCH.md] and copied exactly. Numbers read from the code are marked [NUMBER FROM CODE] with the file.
Words: agent buyers, test-mode orders. Never "real sales" or "real visits" for the demo.

Record the live run in live mode with `creem listen` running (docs/DEMO.md, pre-stage checklist). Waits may be sped up in the edit. Every sped-up stretch carries the caption "sped up".

| Time | Part | On screen | Spoken (exact words) |
|---|---|---|---|
| 0:00 to 0:15 | Problem (15 s) | Title card: "Primordial". Then a plain card: "Which product? For whom? At what price?" | "Every founder has to decide what to launch: which product, for whom, at what price. Today they decide by gut, or they build it and A/B test for weeks. Gut is wrong most of the time. A/B testing only starts after you've built the thing, and it needs traffic most founders don't have." |
| 0:15 to 0:35 | What it does (20 s) | The dashboard in live mode. Three captions appear in turn: "Simulate", "Pilot", "Decide". | "Primordial gives founders the numbers before they build. Simulate: it writes 24 [NUMBER FROM PITCH.md] versions of your idea, and a market model built from the live web predicts which ones people would buy. Pilot: the best bets go on sale through CREEM, and buyers visit. Every order corrects the model. Decide: you see, in numbers, which version to launch and at what price." |
| 0:35 to 0:45 | Live run (50 s, part 1) | Type an idea in the header box. Press **Plant**. The planting overlay: "Reading the idea", "Modelling who would buy", "Writing 24 products", "World model picks 5 to launch", "Launching on CREEM". | "We type an idea and plant it. That is the last button we press. It writes the versions and puts the best bets on sale as CREEM test products." |
| 0:45 to 1:00 | Live run (part 2) | Idea card: "Autopilot · round 1 of up to 4 · agent buyers are shopping". Zoom on **Pilot buyers · one dot per visit**: dots flicker, then land green or grey. Zoom on one buyer's quote. Caption: "sped up". | "Now it runs on autopilot. Each dot is one agent buyer visiting a product. They are agent buyers on four different models [NUMBER FROM PITCH.md], paying through CREEM in test mode. Each one says why it bought or passed." |
| 1:00 to 1:15 | Live run (part 3) | Idea card: "evolving: losers out, winners breed". The "Reality voted" overlay. Zoom on **How the model learns · 200 guesses about this market**: dots turn red. Caption: "sped up". | "Then it breeds a new generation. Losers die and winners get children. These dots are 200 [NUMBER FROM PITCH.md] simulated markets. The ones that predicted the test-mode orders wrong turn red and drop out." |
| 1:15 to 1:25 | Live run (part 4) | The **Launch this** card turns to "Launch this · autopilot finished", with a green ring. Hold on the title, the price and "Ahead in N% of draws". | "It stops by itself when one version is ahead in 90% [NUMBER FROM CODE: Dashboard.tsx, AUTO.sure] of draws. That is the answer: which version, at what price, and how sure." |
| 1:25 to 1:45 | Proof on recorded purchases (20 s) | The **Results** sheet: the race chart running to 2,000 visits, then the table. Caption: "Simulated visits at real conversion rates · recorded shop data (REES46)". | "We tested the launch rule on recorded purchases from two real shops, 1.6 million [NUMBER FROM PITCH.md] sessions in one of them. After 2,000 [NUMBER FROM PITCH.md] simulated visits, it ends on a truly top-3 [NUMBER FROM PITCH.md] product about 9 times in 10 [NUMBER FROM PITCH.md] on the first shop and 8 in 10 [NUMBER FROM PITCH.md] on the second. A tuned A/B test manages 7 in 10 and 3 in 10 [NUMBER FROM PITCH.md], and earns a bit more revenue." |
| 1:45 to 1:55 | The judge challenge (10 s) | **Can you beat it?** sheet. Three phones get picked. Press **Run 2,000 visits**. The lines race. Hold on the result line. | "Can you beat it? Pick 3 [NUMBER FROM CODE: Challenge.tsx, PICKS] of 12 [NUMBER FROM CODE: challengeData.ts] real phones from a real store. Same visits, real conversion rates. Primordial never sees the names." |
| 1:55 to 2:00 | Close (5 s) | Dashboard with the **Launch this** card. End card: "Primordial · team Ambition". | "Founders shouldn't launch on gut. Simulate, pilot, then decide with numbers." |

## Notes for the edit

1. The planting overlay says "World model picks 5 to launch". The code picks 2 to 5 (`pickLive` in `src/world/index.ts`). Do not voice the 5.
2. Green dots mean the agent chose to buy. Orders count when CREEM's webhook arrives. Keep `creem listen` running while recording.
3. On the challenge, do not voice the "×" multiple on the result line. Let the dollar amounts show.
4. Say "agent buyers on four different models" only if `VERDA_API_KEY` was set for the recording. Without it, all buyers are Claude.
5. If the live run fails while recording, record mock mode instead (`DATA_SOURCE=mock npm run dev`, then **Run on autopilot**), caption it "offline mode, simulated orders, no agent buyers", and cut the agent buyer lines from the 0:45 shot.
