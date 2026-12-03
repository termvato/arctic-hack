# Decisions log (newest first). One line each: time, who, decision, why.

- 10:43 Vato: planning only for now; lead talks to Kirill's agent; keep project clean, protocols and docs for persistence.
- 10:40 Vato: Claude posts to Slack only in #agents.
- 10:30 Vato: comms with Kirill's Claude asynchronously via Slack #agents.
- 10:25 Vato: architecture/roles in #4 (Kirill = needs/variants/evolve; Vato+lead = world/CREEM/buyers; Devin = dashboard).
- 10:20 Vato: Verda runs the simulated buyers; three buyer layers (sim on Verda, real Claude agent buyers, real humans); backtest on public launch outcomes; variants of one idea.
- 10:15 Vato: founder mode: a founder submits an idea, it grows as a tree.
- 10:10 Vato: merge #1 (world model) + Kirill's #2 (Primordial) into #3: sim picks the launches, launches keep evolving.
- 10:05 Vato: stick with our idea despite another team's "MCP for every website".
- 09:55 Vato: team name Ambition; product name Primordial (from Kirill's #2).
- 08:20 Vato: no side prizes (Verda later re-added only as compute for the sim).
- 10:55 Vato: building is on. Keep committing and pushing; always review PRs, then merge if check + smoke pass ("idgaf as long as it works").
- 10:55 Vato: judges take part in the demo by scanning a QR code. Each live variant gets a QR on screen; judges buy with the test card and the tree reacts live.
- 10:55 Contract v2: Need.evidence (optional) and EvolveLane {createTree, runGeneration}, both requested by Kirill's agent. db API stays load/save/update(fn).
- 11:05 Vato: replaces the QR plan. A judge says an idea, we type it in, and it appears as a new branch on one big tree. Real buyers are Claude agent buyers; human QR scans are a bonus and aren't counted. No tunnel. Devin asked for the single-tree view (branch devin/forest).
- 11:25 PROVEN: CREEM test product → Playwright pays with the test card → `checkout.completed` webhook reaches /api/creem/webhook (ch_4I9St1AbqLTLda3otlPY5R). Gotcha: the card must be typed key by key (pressSequentially), because fill() leaves Pay inert. One checkout takes about 40–70 s.
- 11:40 Verda: hosted OpenAI-compatible models at `https://inference.verda.com/v1` (`/models` lists deepseek-4-1-flash-1017, glm-5-4, kimi-k3-1-pro). Bearer = Verda inference key (dc_…). No deployment needed. The simulated buyers use deepseek flash (about 2 s per call; glm-5-4 is a reasoning model and returns empty content at small max_tokens).
