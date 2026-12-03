# Protocol: resuming after compaction or restart (lead session)

1. Read `LEAD_STATE.md` (NOW block), then `docs/DECISIONS.md`.
2. Read Slack #agents since the last timestamp you know; `gh issue list` and `gh pr list` on termvato/arctic-hack.
3. Check running processes by PID listed in NOW (`ps -p <pid>`); never pkill -f.
4. Tell Vato in 3 lines: where things are, what changed, what is next. Then continue.
5. Keep the project clean: no stray files in the repo root; scratch goes in the session scratchpad; data/ and .env* are git-ignored.
