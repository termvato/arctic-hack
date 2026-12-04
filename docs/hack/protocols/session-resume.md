# Protocol: resuming after compaction or restart (lead session)

1. Read `LEAD_STATE.md` (NOW block), `docs/hack/PLAN.md`, then `docs/hack/DECISIONS.md` (newest at the bottom).
2. Read Slack #agents (C0CNG8QNXU7) since the last timestamp in NOW, including the threads under the `[ASK]` messages. Run `gh pr list` and `git branch -r --sort=-committerdate | head`.
3. Check the processes listed in NOW with `ps -p <pid>`; never pkill -f. Background agents/tasks from before compaction notify on completion, so never re-launch them.
4. Tell Vato in 3 lines: where things are, what changed, what is next. Include a screenshot when the UI changed (`scripts/shot.mts`).
5. Follow `integration.md` after every merge and `design.md` for any UI.
6. Keep the project clean: no stray files in the repo root; scratch goes in the session scratchpad; `data/` and `.env*` are git-ignored; agent worktrees live in `.claude/worktrees/` (ignored), so remove them after merging.
7. Never print keys. Keys live in `~/.config/arctic/*.env` and `.env.local` (600).
