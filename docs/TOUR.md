# Guided demo (Tour)

**Default: 20 seconds** (the **Guided demo** button, or `/?demo=1`). It starts at once and never waits: 4 stops of 5 s,
a 20-second bar, counter "1 of 4", captions only. Then the overlay fades out and leaves the live dashboard (no end card).

| # | Lights up | Caption |
|---|---|---|
| 1 | idea box (the idea's text is typed in as a picture; nothing is submitted) | You type an idea. |
| 2 | market twin (every version's predicted buy rate) | It predicts every version. |
| 3 | Agent buyers grid (dots land, sales tick) | Real checkouts correct it. |
| 4 | Predicted launch outcome (`data-tour="launch"`) | It tells you what to launch. |

**One minute: `/?demo=60`.** Auto on, 10 s per stop, a 60-second bar; the arrow keys override it.
Both versions replay the recorded run of one idea (`src/components/replay.ts`) across their run time: a virtual
clock walks from the idea's planting to its last order, each generation an equal slot, so buyers land, sales tick,
versions die and the twin fan tightens. The idea is `TOUR_REPLAY_TREE`, else the selected one, else (under 2 judged
generations) the one with the most. The card says "recorded run · replayed at Nx" (real duration / run time). Polling
keeps running; the view snaps back to the current state at the end or on exit. The tour starts nothing; while autopilot
runs, it shows that live run instead of a replay.
Edit the words in `QUICK_STEPS` and `STEPS` in `src/components/Tour.tsx`.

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
