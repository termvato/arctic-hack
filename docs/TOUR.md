# Guided demo (Tour)

A one-minute walkthrough of the live dashboard for the pitch (docs/PITCH.md). Start it with the **Guided demo** button in
the header or `/?demo=1`. It runs on its own (auto on, 10 s per stop, a 60-second bar across the top); the arrow keys
override it. Starting the tour starts one live run (the dashboard's autopilot) on the selected idea, or plants
`TOUR_EXAMPLE_IDEA` first if there is none; it never starts a second run, and exiting does not stop it. A pulsing
"live run · round N" line shows on the card. Otherwise the tour only points and reads state.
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
