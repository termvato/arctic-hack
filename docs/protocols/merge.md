# Protocol: merging into main

1. Work lands only through PRs from `kirill/*`, `vato/*`, `devin/*`. The lead merges.
2. Gate: `npm run check && npm run smoke` pass on the PR branch rebased on `main`. Lead reruns them locally; agent reports are claims.
3. Lead reads the diff: files only in the author's lane, no secrets, no new packages without the lead, no Claude attribution lines.
4. Gate checks by exit code, not by grepping output (smoke prints "error 0.30…").
5. After merging, follow `integration.md`: run the touched path on the app, screenshot, post `[MERGE]` in #agents, update `LEAD_STATE.md` NOW, tell Vato.
6. Merge windows: 12:00, 13:00, 14:00, 15:00, 16:00 (code freeze). Backup recording at 13:00.
