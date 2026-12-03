# Guided demo (Tour)

A one-minute walkthrough of the live dashboard for the pitch (docs/PITCH.md). Start it with the **Guided demo** button in
the header or `/?demo=1`. It runs on its own (auto on, 10 s per stop, a 60-second bar across the top); the arrow keys
override it. While it plays, the dashboard replays the recorded run of one idea (`src/components/replay.ts`): a virtual
clock walks from the idea's planting to its last order, each generation an equal slot, so buyers land, sales tick,
versions die and the twin fan tightens. The idea is `TOUR_REPLAY_TREE`, else the selected one, else (under 2 judged
generations) the one with the most. The card says "recorded run · replayed at Nx" (real duration / 60 s). Polling keeps
running; the view snaps back to the current state at the end card or on exit. The tour starts nothing; while autopilot
runs, it shows that live run instead of a replay.
Edit the words in `STEPS` in `src/components/Tour.tsx` (caption at most 8 words, plus one short technical line).

| # | Chapter | Lights up | Caption · technical line | Waits for |
|---|---|---|---|---|
| 1 | | full-screen, 6 s | No founder should launch on gut. | |
| 2 | PREDICT | idea box + market twin | the market twin predicts sales · a particle filter over buyers | an idea, the twin |
| 3 | PREDICT | Harsh truth verdict | human buyers modelled · web research and synthetic humans set the prior | |
| 4 | IMPROVE | Evolution (live versions) | losers die, winners breed · Thompson sampling picks who gets traffic | versions |
| 5 | CORRECT | predicted vs actual + agent buyers | test-mode orders correct predictions · every checkout reweights the curves | test-mode orders (holds up to 8 s more) |
| 6 | | Predicted launch outcome (`data-tour="launch"`) | agent market measured, human market modelled | a leading version |
| end | | full-screen, 4 s | Predict. Improve. Correct. | |
| 8 | extra | Results race chart | figures from `raceData.ts` | |
| 9 | extra | Can you beat it? prices | | |

Stops 8 and 9 are not in the auto run (the counter reads "N of 6"). A stop whose state has not happened yet shows an amber waiting line and lights up
green when it arrives; it never blocks.

**Keys:** Right, Space or Page Down next · Left or Page Up back · 1 to 9 jump · Home first, End last ·
A toggles auto · Esc exits (in the idea box, Esc first leaves the box). Clicks outside the lit area do nothing.
