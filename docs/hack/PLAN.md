# PLAN: Primordial (team Ambition), the build plan for the day. Lead keeps this current.

## What we are building (issue #3; diagram: https://claude.ai/artifact/QEFPmM88kyUYKgyh72kMMw)
An agent that evolves tiny online businesses:
- A judge says an idea, and it grows as a new branch on one big tree.
- A world model of buyers (Keenable evidence → buyer types → 200 market twins) screens 24 variants per generation.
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

## Plan to submission (written 13:30 EET, Thu 3 Dec; real clock, Finland time)
Earlier entries in DECISIONS and LEAD_STATE carry times about 2 h ahead of the real clock. Times below are correct.

**The story we submit:** "We had real robot data and no idea what to charge. Primordial tested it on buyers and put it on sale." The SO-101 dataset is the first use case. The PDFs are the side products.

| When (EET) | What | Owner | Done when |
|---|---|---|---|
| 13:30–14:00 | SO-101 pricing tree: 3 buyer rounds, 2 generations, on the fixed code (no checkout cap) | lead | tree-eb5c3e8275 has 2 reports and a winning price |
| 14:00 | Publish the SO-101 dataset live on CREEM at the winning price (Vato approved 13:20) | lead | live product link sent to Vato and in README |
| 14:00–14:30 | Headline fix: no percent change from a tiny base; show "predicted X sales, got Y" as the main number | lead (tells Kirill) | wedding and drone trees both read sensibly |
| 14:00–15:00 | Projector pass and "On sale now" row labels | Kirill | PR merged, gate green |
| 14:30 | Demo reset: keep the SO-101 tree and one more; remove trees seeded under the cap | lead | `scripts/demo-reset.mts` run, screenshot |
| 14:30–15:00 | Pitch, demo script and README updated to the SO-101 story; video script | lead | docs/pitch/PITCH.md, docs/pitch/DEMO.md, docs/pitch/VIDEO.md |
| 15:00 | Full rehearsal through the tunnel with Vato | Vato + lead | 3 clicks work from the MacBook |
| 16:00 | **Code freeze** (bug fixes only after) | all | main tagged `freeze` |
| 16:30 | Record the 2-minute video (screen capture of the live demo) | Vato | uploaded |
| 17:30 | **Submit** (hard limit 18:00): public repo, video link, 90 s pitch | Vato | form sent |

**Cut if late, in this order:** marketplace cards, open-robot-data idea, extra demo trees, video polish.
**Never cut:** the 3-click live demo working, the honest claims list in docs/pitch/PITCH.md.

### Not doing today
- Scraping and reselling open robot datasets (Vato's idea, 13:20). Each dataset needs a licence check, and the build would not finish before the freeze. It goes in as an idea for Primordial to test demand on.
- Backup video (dropped by Vato).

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
