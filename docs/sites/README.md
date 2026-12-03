# Primordial websites (Framer)

Two public sites explain Primordial before the live demo. Both are built in Framer; this folder keeps the source of their code components so the work is in the repo.

## Pitch site

https://adaptable-office-877201.framer.app

The zoomed out story, and the deck used on stage. Arrow keys (and Page Up, Page Down, Space) move between 9 slides: title, the evolution guide, the problem, the idea (mutate, select, breed), how it works (simulate, pilot, decide), why it works (the market twin), our first case (the SO101 robot data on CREEM), proof, vision. "Live demo" in the header opens the live app.

| File | What it is |
|---|---|
| `pitch/EvolutionTree.tsx` | Slide 2, a step by step guide (Mutate, Pick the best bets, Sell for real, Survivors breed): one idea becomes 24 versions, the best bets go on sale, losers die, winners breed, over 3 rounds, ending on "Launch this". Click a step to replay it. |
| `pitch/MarketTwin.tsx` | 200 candidate demand curves; simulated buyers visit at five prices and every sale reweights the curves, so the wrong ones fade. An illustration of the method, not recorded data. |
| `pitch/SlideNav.tsx` | The slide control: keyboard and on screen arrows, centres each section between the header and the bar. |
| `pitch/build-helpers.js.txt` | Helpers used to build the page through the Framer agent CLI. |

Claims on the page follow the "Do not claim" list in `docs/PITCH.md`.

## Judges' site

https://charming-adapts-923204.framer.app

The earlier one page explainer (light "living lab" look).

| File | What it is |
|---|---|
| `judges/PrimordialSoup.tsx` | Opening canvas of drifting cells. |
| `judges/EvolutionScroll.tsx` | Scroll pinned walk through Imagine, Sell for real, Learn, Repeat. |
| `judges/CountUp.tsx` | Count up numbers for the proof section. |

## Notes

Each `.tsx` file starts with `// @ts-nocheck` and `/* eslint-disable */` because it runs inside Framer, which provides the `framer` and `framer-motion` modules; the app's own type check and lint leave it alone. To edit a component, paste the file (without those two lines if you prefer) into the matching code file in the Framer project.
