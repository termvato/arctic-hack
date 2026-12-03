# PLAN: Primordial (team Ambition), the build plan for the day. Lead keeps this current.

## What we are building (issue #3; diagram: https://claude.ai/artifact/QEFPmM88kyUYKgyh72kMMw)
An agent that evolves tiny online businesses:
- A judge says an idea, and it grows as a new branch on one big tree.
- A world model of buyers (Keenable evidence → buyer types → 50 market twins) screens 24 variants per generation.
- `pickLive` launches 5 on CREEM (test mode).
- Claude agent buyers shop them for real through the test checkout, and the webhook turns each purchase into a Sale.
- Real outcomes kill wrong twins (tempered SMC) and losing variants. Winners breed the next generation.
- A Verda swarm of simulated buyers (with social proof) supplies cheap synthetic labels. They are never stored as sales.
- Backtest: the same model, run as of each launch day through Keenable Time Machine, ranks 19 real Jul–Nov 2026 launches against their outcomes, alongside a naive-LLM baseline and a leaky baseline.
- Foil: MiroFish (87k stars) simulates crowds with no calibration against reality. We close the loop and show the error falling.

## Demo (90 s pitch, 2 min video)
1. A judge says an idea; we type it in, and a branch grows.
2. 24 variants appear as grey dots, and 5 light up as live, with prices.
3. Agent buyers visit: white and grey dots move, and a sale is a colour pop.
4. "Next generation": twins die, the error curve drops, and winners get children.
5. Backtest panel: predicted vs real on the 19 launches, with the leak count at 0.

## Design (Vato, 12:00): Apple aluminium
- White and light-grey ground; agents are white and grey dots; colour pops ONLY for events (sale, death, winner).
- Very clean, elegant, bare-minimum UI: no chrome, no cards inside cards, few words, generous space.
- Every number labelled measured / modelled / cited.

## Timeline (EET)
- 12:00 integration gate 1: mock loop end to end on main ✅ (done 11:50)
- 12:30 one live run: idea → tree → CREEM products → agent buyers → webhook sales → generation
- 13:00 **backup video recording** (mock is fine)
- 13:00–15:00 live polish: dashboard in the aluminium theme, sim-swarm panel, backtest panel, eval chart, residual calibration of the sim
- 15:00 everything live on one laptop; rehearse
- 16:00 **code freeze**
- 16:30 video · 17:30 **submit** (hard 18:00): public repo, 2-min YouTube, 1:30 pitch

## Owners
| Lane | Folder | Owner |
|---|---|---|
| needs, variants, evolve, /api/trees | src/needs src/variants src/evolve | Kirill + his Claude |
| world model, pickLive, posterior | src/world | lead (agents) |
| CREEM, checkout buyer, agent buyers, /api/buyers | src/creem src/buyers | lead |
| Verda sim swarm, /api/sim | src/sim-buyers | lead (Vato's Verda) |
| backtest, /api/backtest | src/backtest | lead (agent running) |
| dashboard design (forest view) | src/components src/app/page.tsx src/app/globals.css | Kirill (from 12:55; Devin stood down) |
| contracts, db, llm, merges, docs | src/contracts src/db src/llm docs | lead |

## Integration checklist (each must be visible in the app, not only in code)
- [x] POST /api/trees → forest branch (mock)
- [x] POST /api/trees/:id/generation → deaths, winners, report (mock)
- [ ] Dashboard button "Next generation" calls it (Devin)
- [ ] /api/buyers round shown as moving agent dots + reasons (Devin)
- [ ] /api/sim swarm panel: simulated vs real buy rate (Devin), plus a residual correction in src/world
- [ ] /api/backtest panel (Devin): PR #12 merged, route live; demo laptop must run `npx tsx scripts/backtest.mts` first
- [ ] Live mode switched on for the demo laptop (`DATA_SOURCE=live`), state reset script
