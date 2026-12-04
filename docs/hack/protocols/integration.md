# Protocol: integrate as we build (Vato, 12:00: "make sure everything is being integrated as we build")

A lane is not done when its code exists. It is done when it runs inside the app.

## Every PR
1. Wire it: a lane change reaches the app through an API route that `/api/state` or the dashboard actually calls. No orphan modules.
2. Mock first: `DATA_SOURCE=mock` gives a deterministic, offline result that the dashboard can render.
3. Say in the PR body: which route or panel shows it, what is mock and what is live.
4. Pass `npm run check && npm run smoke`.

## Lead, after each merge (do not skip)
1. `git pull`, `npm run check && npm run smoke`, push.
2. Run the live path the merge touched on the running app (port 3000):
   - `curl -X POST localhost:3000/api/trees -d '{"text":"…"}'`, then `/api/trees/<id>/generation`;
   - `/api/buyers`, `/api/sim` and `/api/backtest` as they land.
3. Take a screenshot: `npx tsx scripts/shot.mts http://localhost:3000 <scratchpad>/dash.png`. Look at it, and send it to Vato if it changed visibly.
4. Tick the integration checklist in `docs/hack/PLAN.md`; post `[MERGE]` in Slack #agents with what's next for each lane.

## Each hour
- Read Slack #agents and `git branch -r --sort=-committerdate`; ask any lane silent for more than 30 min for status, and ask for unpushed work to be pushed (even WIP).
- One live end-to-end run: `DATA_SOURCE=live npx tsx scripts/live-run.mts "<idea>" 3`. Record the wall time and any failure in `docs/hack/DECISIONS.md`.
