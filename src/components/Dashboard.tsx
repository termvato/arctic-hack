"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { useAppState } from "./useAppState";
import { useBuyers } from "./useBuyers";
import { Lineage } from "./Lineage";
import { BuyerQuotes } from "./BuyerQuotes";
import { ErrorChart } from "./ErrorChart";
import { TwinStrip } from "./TwinStrip";
import { LiveCards } from "./LiveCards";
import { FounderInput } from "./FounderInput";
import { BacktestPanel } from "./BacktestPanel";
import { useBacktest, headline as backtestHeadline } from "./useBacktest";
import { useCountUp } from "./useCountUp";
import { Headline } from "./Headline";
import { Evolution } from "./Evolution";
import { Tile } from "./Tile";
import { Sheet } from "./Sheet";
import { MotionConfig } from "motion/react";
import { Planting } from "./Planting";
import { SPRING } from "./springs";
import { BuyerFeed, latestRound } from "./BuyerFeed";
import { GenSummary, type GenResult } from "./GenSummary";
import { Button } from "./Button";
import { fmtEur } from "./Label";
import { buyRates, latestAgentVisits, type SimRun } from "./market";
import { realRate } from "@/world/real";
import { uniqueReports } from "@/world/calibration";
import { BuyerGrid, CLEAR_WINNER, LaunchThis, TwinFan, pickWinner } from "./Decision";
import { RaceChart } from "./RaceChart";
import { MEASURED } from "./raceData";
import { Challenge } from "./Challenge";
import { Punch, Sold, Ticker, useBump } from "./Juice";
import { Flow, FlowStrip, type FlowData } from "./Flow";
import { HarshTruth } from "./HarshTruth";
import { ByModel } from "./ByModel";

/** Demo flow (docs/DEMO.md): 0 idea, 1 launched, 2 buyers shopping, 3 shopped (next: evolve). */
type Stage = 0 | 1 | 2 | 3;

type Toast = { id: number; msg: string; kind: "error" | "ok" };

async function post<T>(url: string, body?: unknown): Promise<T> {
  const res = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
  const j = (await res.json().catch(() => ({}))) as T & { ok?: boolean; error?: string };
  if (!res.ok || j.ok === false) throw new Error(`${url}: ${j.error ?? `HTTP ${res.status}`}`);
  return j;
}

export function Dashboard() {
  const { state, error } = useAppState(2000);
  const [picked, setPicked] = useState<string | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [busy, setBusy] = useState<Set<"gen" | "buyers" | "sim">>(() => new Set());
  const [sims, setSims] = useState<Record<string, SimRun>>({});
  const backtest = useBacktest();
  const [planting, setPlanting] = useState(false);
  const [gen, setGen] = useState<GenResult | null>(null);

  const toast = (msg: string, kind: Toast["kind"]) => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t, { id, msg, kind }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 6000);
  };

  const trees = useMemo(() => [...(state?.trees ?? [])].sort((a, b) => b.created_at.localeCompare(a.created_at)), [state]);
  // Follow the newest tree unless the user clicked a branch that still exists.
  const tree = trees.find((t) => t.id === picked) ?? trees[0];
  const treeId = tree?.id;
  const need = state?.needs.find((n) => n.tree_id === treeId);
  const buyers = useBuyers(treeId);
  // A sim run describes one generation's shelf; drop it once the branch evolves.
  const sim = treeId && sims[treeId]?.generation === tree?.generation ? sims[treeId] : undefined;

  const view = useMemo(() => {
    const all = state?.variants ?? [];
    const variants = all.filter((v) => v.tree_id === treeId);
    const salesBy = new Map<string, number>();
    for (const s of state?.sales ?? []) salesBy.set(s.variant_id, (salesBy.get(s.variant_id) ?? 0) + 1);
    const viewsBy = new Map<string, number>();
    for (const e of state?.exposures ?? []) viewsBy.set(e.variant_id, (viewsBy.get(e.variant_id) ?? 0) + e.views);
    const live = variants.filter((v) => v.status === "live").map((v) => v.id);
    return {
      all,
      variants,
      salesBy,
      viewsBy,
      rates: buyRates(live, sim, salesBy, viewsBy),
      reports: uniqueReports((state?.reports ?? []).filter((r) => r.tree_id === treeId)),
      twins: (state?.twins ?? []).filter((t) => t.tree_id === treeId),
      totalSales: variants.reduce((a, v) => a + (salesBy.get(v.id) ?? 0), 0),
      allSales: state?.sales.length ?? 0,
      allRevenue: (state?.sales ?? []).reduce((a, x) => a + x.amount_cents, 0),
      allViews: (state?.exposures ?? []).reduce((a, e) => a + e.views, 0),
    };
  }, [state, treeId, sim]);

  // Hero error: the selected branch once it has a generation; until then the branch with the longest history,
  // so a freshly planted idea never blanks the headline during the demo.
  const heroErr = useMemo(() => {
    const all = state?.reports ?? [];
    const seen = (r: (typeof all)[number]) => r.error != null && r.rows.some((x) => x.real_views > 0);
    if (view.reports.some(seen)) return { reports: view.reports, from: null as string | null };
    const byTree = new Map<string, number>();
    for (const r of all) if (seen(r)) byTree.set(r.tree_id, (byTree.get(r.tree_id) ?? 0) + 1);
    const best = [...byTree].sort((a, b) => b[1] - a[1])[0]?.[0];
    const t = state?.trees.find((x) => x.id === best);
    return { reports: all.filter((r) => r.tree_id === best), from: t ? (state?.needs.find((n) => n.tree_id === t.id)?.text ?? t.title) : null };
  }, [state, view.reports]);
  const agentVisits = useMemo(() => latestAgentVisits(buyers.decisions), [buyers.decisions]);
  // Demo flow (docs/DEMO.md): Idea -> Launch (5 live) -> Buyers -> Evolve. The next click is the primary button.
  const liveIds = new Set(view.variants.filter((v) => v.status === "live").map((v) => v.id));
  const shopped = agentVisits.some((v) => liveIds.has(v.variant_id));
  const stage: Stage = planting || !tree ? 0 : buyers.running ? 2 : shopped ? 3 : 1;
  const nextIsBuyers = stage === 1;
  const round = latestRound(buyers.decisions);
  const twinBuyerTypes = useMemo(() => (state?.buyer_types ?? []).filter((b) => b.need_id === need?.id), [state, need?.id]);
  const winner = useMemo(() => pickWinner(view.variants, view.salesBy, view.viewsBy, view.allViews ? view.allSales / view.allViews : 0.3), [view]);
  const clearWin = !!winner && winner.sure >= CLEAR_WINNER;
  // Agent buy rates are not a forecast for people: rescale the best live product to real-shopper level (src/world/real.ts).
  const real = useMemo(() => {
    if (!view.allViews) return null;
    const rated = view.variants.filter((v) => v.status === "live" && (view.viewsBy.get(v.id) ?? 0) > 0);
    if (!rated.length) return null;
    return Math.round(1000 * Math.max(...rated.map((v) => realRate(view.salesBy.get(v.id) ?? 0, view.viewsBy.get(v.id) ?? 0, view.allSales / view.allViews))));
  }, [view]);

  const run = async (what: "gen" | "buyers" | "sim") => {
    if (!treeId) return;
    if (busy.has(what)) return;
    setBusy((b) => new Set(b).add(what));
    try {
      if (what === "gen") {
        const prev = [...view.reports].sort((a, b) => b.generation - a.generation)[0];
        const { report } = await post<{ report?: { generation: number; killed: string[]; cloned: string[]; error: number | null; twins_alive: number } }>(`/api/trees/${encodeURIComponent(treeId)}/generation`);
        if (report) {
          const id = Date.now();
          setGen({ id, generation: report.generation, winners: report.cloned.length, died: report.killed.length, errBefore: prev?.error ?? null, errAfter: report.error, twins: report.twins_alive });
          setTimeout(() => setGen((g) => (g?.id === id ? null : g)), 6000);
        } else toast("Next generation done.", "ok");
      } else if (what === "buyers") {
        const r = await post<{ already_running?: boolean }>("/api/buyers", { tree_id: treeId });
        toast(r.already_running ? "Buyers are already shopping." : state?.mode === "live" ? "Agent buyers sent." : "Mock mode: agent buyers only shop in live mode.", "ok");
      } else {
        const r = await post<SimRun>("/api/sim", { tree_id: treeId });
        setSims((s) => ({ ...s, [treeId]: r }));
      }
    } catch (e) {
      toast(e instanceof Error ? e.message : String(e), "error");
    } finally {
      setBusy((b) => {
        const n = new Set(b);
        n.delete(what);
        return n;
      });
    }
  };

  // Autopilot (Vato, 3 Dec): no button pressing. Buyers shop, the generation evolves, and it repeats until the model
  // is sure enough which version to launch (or 4 rounds), then stops on the "Launch this" card.
  const AUTO = { sure: 0.9, minRounds: 2, maxRounds: 4 };
  const [auto, setAuto] = useState<{ tree: string; round: number; step: string } | null>(null);
  const [autoDone, setAutoDone] = useState<string | null>(null);
  const live_ = useRef({ run, winner, stop: false, hasSim: false, treeId: undefined as string | undefined });
  useEffect(() => { live_.current.run = run; live_.current.winner = winner; live_.current.hasSim = !!sim; live_.current.treeId = treeId; });
  const autopilot = async (id: string) => {
    if (auto) return;
    live_.current.stop = false;
    setAutoDone(null);
    const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
    try {
      for (let round = 1; round <= AUTO.maxRounds && !live_.current.stop; round++) {
        setAuto({ tree: id, round, step: "agent buyers are shopping" });
        // The simulated crowd (Verda, about 15 s) shops the same shelf alongside, once per generation. Optional: run() reports a failure and carries on.
        if (!live_.current.hasSim && live_.current.treeId === id) void live_.current.run("sim");
        await post("/api/buyers", { tree_id: id });
        await sleep(1500);
        for (let i = 0; i < 240 && !live_.current.stop; i++) {
          const j = (await (await fetch(`/api/buyers?tree_id=${encodeURIComponent(id)}`, { cache: "no-store" })).json()) as { running?: boolean };
          if (!j.running) break;
          await sleep(1000);
        }
        await sleep(2500); // let the last webhooks land and the screen catch up
        const w = live_.current.winner;
        if (live_.current.stop || (round >= AUTO.minRounds && w && w.sure >= AUTO.sure) || round === AUTO.maxRounds) break;
        setAuto({ tree: id, round, step: "evolving: losers out, winners breed" });
        await live_.current.run("gen");
        await sleep(2000);
      }
      if (!live_.current.stop) setAutoDone(id);
    } catch (e) {
      toast(e instanceof Error ? e.message : String(e), "error");
    } finally {
      setAuto(null);
    }
  };
  // A freshly planted idea runs on autopilot by itself.
  // `planted` is the id the plant call returned; it starts once, when the screen has switched to that tree. The timer
  // is not tied to a render (state polls re-render every second, which used to clear it before it fired).
  const planted = useRef<string | null>(null);
  const startAuto = useRef(autopilot);
  useEffect(() => { startAuto.current = autopilot; });
  useEffect(() => {
    const id = planted.current;
    if (!id || planting || treeId !== id || !state?.mode) return;
    planted.current = null;
    if (state.mode === "live") setTimeout(() => void startAuto.current(id), 1200);
  }, [planting, treeId, state?.mode]);

  const [sheet, setSheet] = useState<null | "forest" | "sale" | "buyers" | "backtest" | "model" | "results" | "challenge" | "flow">(null);
  const bt = backtestHeadline(backtest);
  const lastBuy = [...buyers.decisions].reverse().find((d) => d.buy) ?? buyers.decisions.at(-1);
  const live = view.variants.filter((v) => v.status === "live");
  // Live flowchart ("How it works"): every field is read from state; see Flow.tsx for how the active step is derived.
  const flow: FlowData = useMemo(() => {
    const rep = [...view.reports].sort((a, b) => b.generation - a.generation).find((r) => r.rows.some((x) => x.real_views > 0));
    const personas = sim ? new Set(sim.per_persona.map((p) => p.persona_id)).size : 0;
    return {
      idea: tree ? (need?.text ?? tree.title) : null,
      planting, simBusy: busy.has("sim"), buyersRunning: buyers.running, inFlight: buyers.inFlight, genBusy: busy.has("gen"),
      auto: auto ? { round: auto.round, step: auto.step } : null, done: !!treeId && autoDone === treeId, autoRule: { sure: AUTO.sure, maxRounds: AUTO.maxRounds },
      generation: tree?.generation ?? null,
      versions: view.variants.filter((v) => v.generation === tree?.generation).length,
      twinsAlive: view.twins.filter((t) => t.alive).length, twinsDropped: view.twins.filter((t) => !t.alive).length,
      live: live.length, round: { visits: round.visits, buys: round.buys }, shopped,
      report: rep ? { generation: rep.generation, predicted: rep.rows.reduce((a, x) => a + x.predicted_p_buy * x.real_views, 0), actual: rep.rows.reduce((a, x) => a + x.real_sales, 0), killed: rep.killed.length, bred: rep.cloned.length } : null,
      sim: sim ? { personas, views: sim.per_variant.reduce((a, x) => a + x.views, 0), buys: sim.per_variant.reduce((a, x) => a + x.buys, 0), seconds: Math.round(sim.ms / 1000) } : null,
      winner: winner ? { title: winner.v.title, price_cents: winner.v.price_cents, sure: winner.sure } : null,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- rebuilt from the values below; AUTO is constant
  }, [view, tree, need, planting, busy, buyers.running, buyers.inFlight, auto, autoDone, treeId, live.length, round.visits, round.buys, shopped, sim, winner]);

  return (
    <MotionConfig reducedMotion="user" transition={SPRING}>
      <div className="relative flex min-h-screen flex-col bg-ground text-ink">
        <div className="aurora" aria-hidden />
        <header className="chrome sticky top-0 z-40 flex items-center gap-8 px-10 py-4">
          <div className="flex shrink-0 items-center gap-2.5">
            <span className="ping h-2.5 w-2.5 rounded-full bg-accent shadow-[0_0_14px_var(--accent)]" />
            <span className="text-xl font-semibold tracking-tight">Primordial</span>
          </div>
          <FounderInput onToast={toast} onStarted={(id) => { planted.current = id ?? null; setPicked(null); }} onBusy={setPlanting} />
          <div className="flex shrink-0 items-center gap-3 text-sm text-ink-2">
            <button type="button" onClick={() => setSheet("flow")} className="rounded-full border border-hairline px-4 py-1.5 font-medium text-ink transition-colors hover:border-[#3a3a40]">How it works</button>
            <button type="button" onClick={() => setSheet("challenge")} className="rounded-full border border-hairline px-4 py-1.5 font-medium text-ink transition-colors hover:border-[#3a3a40]">Can you beat it?</button>
            <button type="button" onClick={() => setSheet("results")} className="rounded-full border border-hairline px-4 py-1.5 font-medium text-ink transition-colors hover:border-[#3a3a40]">Results</button>
            {error && <span className="text-death">offline</span>}
            {state && (
              <span className="flex items-center gap-1.5 rounded-full border border-hairline px-3 py-1 uppercase tracking-wider">
                <span className={`h-1.5 w-1.5 rounded-full ${state.mode === "live" ? "breathe bg-sale" : "bg-ink-3"}`} />
                {state.mode}
              </span>
            )}
          </div>
        </header>

        {tree && <Ticker decisions={buyers.decisions} sales={state?.sales ?? []} variants={view.variants} reports={view.reports} running={buyers.running || !!auto} />}
        <FlowStrip d={flow} onOpen={() => setSheet("flow")} />

        <main className="relative z-10 grid min-h-0 flex-1 grid-cols-12 grid-rows-[auto_auto_auto_minmax(420px,1fr)_auto] gap-4 px-10 pb-8 pt-2">
          <div className="col-span-12 grid grid-cols-1 gap-x-10 gap-y-6 pb-2 xl:grid-cols-[minmax(0,42fr)_minmax(0,58fr)]">
            <div className="flex min-w-0 flex-col justify-between gap-5">
              {tree && (
                <div className="min-w-0">
                  <div className="text-sm text-ink-2">Idea · generation <Punch value={tree.generation}>{tree.generation}</Punch> · <Punch value={view.totalSales}>{view.totalSales}</Punch> sold</div>
                  <div className="line-clamp-2 text-2xl font-semibold tracking-tight" title={need?.text ?? tree.title}>{need?.text ?? tree.title}</div>
                </div>
              )}
              <button type="button" onClick={() => setSheet("model")} className="min-w-0 text-left" title="Open the error curve and the market twin">
                <Headline reports={heroErr.reports} from={heroErr.from} />
              </button>
              {tree && (
                <div className="flex min-w-0 items-center gap-2">
                  {auto ? (
                    <Button onClick={() => { live_.current.stop = true; }} title="Stop after the current step">Stop</Button>
                  ) : (
                    <Button primary onClick={() => treeId && autopilot(treeId)} title="Runs buyers and generations by itself until the model is 90% sure what to launch (at most 4 rounds)">{autoDone === treeId ? "Run again" : "Run on autopilot"}</Button>
                  )}
                  <Button primary={false} busy={busy.has("buyers") || buyers.running} onClick={() => run("buyers")} title="Claude, DeepSeek, Kimi and GLM agent buyers visit the live products and pay with the CREEM test card">
                    {buyers.running ? "Buyers shopping…" : "Send buyers"}
                  </Button>
                  <Button primary={false} busy={busy.has("gen") || buyers.running} onClick={() => run("gen")} title="Reality judges this generation: wrong twins die, losers die, winners breed">
                    {busy.has("gen") ? "Evolving…" : "Next generation"}
                  </Button>
                  {auto && (
                    <span className="flex min-w-0 flex-1 items-center gap-2 text-sm text-ink-2" title={`Autopilot · round ${auto.round} of up to ${AUTO.maxRounds} · ${auto.step}`}>
                      <span className="breathe h-2 w-2 shrink-0 rounded-full bg-sale" />
                      <span className="truncate">Autopilot · round {auto.round} of up to {AUTO.maxRounds} · {auto.step}</span>
                    </span>
                  )}
                </div>
              )}
            </div>
            <button type="button" onClick={() => setSheet("model")} className="group flex min-h-[300px] min-w-0 flex-col text-left" title="Open how the market twin learns">
              <span className="mb-2 flex items-center justify-between gap-3 text-sm">
                <span className="truncate font-medium tracking-wide text-ink-2">Market twin · {view.twins.filter((t) => t.alive).length || 200} demand curves against what agent buyers did</span>
                <span className="shrink-0 text-ink-3 transition-colors group-hover:text-ink-2">How it learns ↗</span>
              </span>
              <TwinFan key={treeId ?? "none"} twins={view.twins} variants={view.variants} buyerTypes={twinBuyerTypes} salesBy={view.salesBy} viewsBy={view.viewsBy} rep={winner?.v ?? null} />
            </button>
          </div>

          <Tile className={`col-span-12 md:col-span-6 lg:col-span-5 ${clearWin && autoDone === treeId ? "win-pulse" : ""}`} title={`Predicted launch outcome · ${winner && !clearWin ? "no clear winner yet" : autoDone === treeId ? "autopilot finished" : auto ? "leading so far" : "launch this"}`} i={0}>
            <LaunchThis pick={winner} />
          </Tile>
          <Tile className="col-span-12 md:col-span-6 lg:col-span-7" title="Agent buyers · one dot per visit, by generation" hint="Reasons · tests" onOpen={() => setSheet("buyers")} i={1}>
            <BuyerGrid key={treeId ?? "none"} decisions={buyers.decisions} variants={view.variants} running={buyers.running} inFlight={buyers.inFlight} expected={live.length * 3} />
          </Tile>
          <Tile className="col-span-12" title="By model · each model is its own agent buyer" i={2}><ByModel decisions={buyers.decisions} variants={view.variants} /></Tile>

          <HarshTruth key={treeId ?? "none"} treeId={treeId} className="col-span-12" />
          <Tile className="col-span-12 lg:col-span-8" title="Evolution" hint="All ideas" onOpen={() => setSheet("forest")} i={0}>
            <div className="relative flex min-h-0 flex-1 flex-col">
              <Planting active={planting} />
              <GenSummary result={gen} />
              <Evolution variants={view.variants} salesBy={view.salesBy} />
              {/* Fixed room for 3 quotes; the timeline above gives way (its lowest chips are the dead ones). */}
              <div className="flex shrink-0 flex-col pt-4">
                <BuyerQuotes decisions={buyers.decisions} variants={view.variants} running={buyers.running} max={3} />
              </div>
            </div>
            <div className="mt-3 flex gap-5 text-xs text-ink-3">
              <span><span className="mr-1.5 inline-block h-2 w-2 rounded-full bg-accent align-middle" />live · winner</span>
              <span><span className="mr-1.5 inline-block h-2 w-2 rounded-full bg-death align-middle" />died</span>
              <span><span className="mr-1.5 inline-block h-2 w-2 rounded-full bg-ink-3 align-middle" />benched</span>
              <span className="text-sale">n✓ test-mode sales</span>
            </div>
          </Tile>

          <Tile className="col-span-12 lg:col-span-4" title={`On sale now · ${live.length}`} hint="QR codes" onOpen={() => setSheet("sale")} i={1}>
            <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
              {live.length ? (
                live.map((v) => (
                  <SaleRow key={v.id} sales={view.salesBy.get(v.id) ?? 0}>
                    <span className="ping h-2 w-2 shrink-0 rounded-full bg-accent" />
                    <span className="min-w-0 flex-1" title={`${v.title}\n${v.pitch}`}>
                      <span className="block truncate text-[15px]">{v.title}</span>
                      {/* What sets it apart from its siblings: titles can repeat across one idea's variants. */}
                      <span className="block truncate text-sm text-ink-3">{v.product_type} · for {v.audience}{v.mutation ? ` · ${v.mutation}` : ""}</span>
                    </span>
                    <span className="text-lg font-semibold tabular-nums">{fmtEur(v.price_cents)}</span>
                    <Sold n={view.salesBy.get(v.id) ?? 0} priceCents={v.price_cents} className={`w-14 text-right text-sm tabular-nums ${view.salesBy.get(v.id) ? "font-medium text-sale" : "text-ink-3"}`} />
                  </SaleRow>
                ))
              ) : (
                <div className="grid flex-1 place-items-center text-ink-3">Nothing on sale yet.</div>
              )}
            </div>
          </Tile>

          <Tile className="col-span-12 lg:col-span-6" title="Launch rule on recorded purchases" hint="Results" onOpen={() => setSheet("results")} i={2}>
            <RaceChart height={210} compact />
          </Tile>

          <Tile className="col-span-12 md:col-span-6 lg:col-span-3" title="Agent buyers" hint="Reasons · tests" onOpen={() => setSheet("buyers")} i={3}>
            <BigNum value={round.visits ? round.buys / round.visits : null} fmt={(n) => `${Math.round(n * 100)}%`} />
            <div className="truncate text-ink-2">{round.visits ? `${round.buys} of ${round.visits} bought${round.engines ? ` · ${round.engines}` : ""}` : "Send buyers to measure"}</div>
            <div className="truncate text-sm text-ink-3"><Punch value={view.allSales}>{view.allSales}</Punch> test-mode orders · 3 of 4 buyer models served by Verda</div>
            {real ? <div className="mt-1 line-clamp-2 text-sm text-ink-3" title="Level from 1.6M recorded shop sessions (REES46); ranking from our agent buyers">human market: about <span className="font-medium text-ink-2">{real} in 1,000</span> · modelled from recorded shop data, not measured</div>
              : lastBuy && <div className="mt-1 line-clamp-1 text-sm italic text-ink-3">“{lastBuy.reason}”</div>}
          </Tile>

          <Tile className="col-span-12 md:col-span-6 lg:col-span-3" title={`Backtest · ${backtest?.n ?? 19} real launches`} hint="All methods" onOpen={() => setSheet("backtest")} i={4}>
            <BigNum value={bt.model?.spearman?.est ?? null} fmt={(n) => `ρ ${n.toFixed(2)}`} />
            <div className="text-ink-2">{bt.price?.spearman?.est != null ? `vs ${bt.price.spearman.est.toFixed(2)} for price alone · ${bt.leaks ?? 0} leaked pages` : "rank vs real outcomes"}</div>
          </Tile>
        </main>

        <Sheet open={sheet === "forest"} title="Evolution: every idea's family tree" onClose={() => setSheet(null)}>
          <div className="flex flex-col gap-6">
            <div className="flex flex-wrap gap-2" role="tablist" aria-label="Ideas">
              {trees.map((t) => {
                const text = state?.needs.find((n) => n.tree_id === t.id)?.text ?? t.title;
                const on = t.id === treeId;
                return (
                  <button key={t.id} type="button" role="tab" aria-selected={on} onClick={() => setPicked(t.id)} title={text}
                    className={`press max-w-[300px] truncate rounded-full border px-4 py-1.5 text-sm ${on ? "border-ink bg-ink text-ground" : "border-hairline text-ink-2 hover:text-ink"}`}>
                    {text} <span className={on ? "text-ground/60" : "text-ink-3"}>· gen {t.generation}</span>
                  </button>
                );
              })}
            </div>
            <div className="flex flex-wrap gap-x-6 gap-y-1 text-sm text-ink-2">
              <span><span className="mr-2 inline-block h-3 w-3 rounded-[4px] border-2 border-accent bg-accent/20 align-middle shadow-[0_0_8px_var(--accent)]" />winner: sold best, bred children</span>
              <span><span className="mr-2 inline-block h-3 w-3 rounded-[4px] border border-accent align-middle" />on sale now</span>
              <span><span className="mr-2 inline-block h-3 w-3 rounded-[4px] border border-hairline align-middle" />benched: not proven bad, off the shelf</span>
              <span><span className="mr-2 text-death">✕</span>died: clearly worse than the best</span>
              <span className="text-sale">n sold = test-mode orders from agent buyers</span>
            </div>
            <Lineage variants={view.variants} salesBy={view.salesBy} viewsBy={view.viewsBy} />
          </div>
        </Sheet>
        <Sheet open={sheet === "sale"} title={`On sale now · ${need?.text ?? ""}`} onClose={() => setSheet(null)}>
          <div className="mx-auto flex max-w-3xl flex-col gap-4">
            <div className="flex items-center justify-between text-sm text-ink-2">
              <span>○ simulated vs ● real buy rate on each product</span>
              <Button busy={busy.has("sim")} onClick={() => run("sim")} title="The simulated crowd (Verda) shops this generation">{busy.has("sim") ? "Simulating…" : "Simulate crowd"}</Button>
            </div>
            <LiveCards variants={view.variants} salesBy={view.salesBy} viewsBy={view.viewsBy} rates={view.rates} />
          </div>
        </Sheet>
        <Sheet open={sheet === "buyers"} title="Agent buyers: who bought and why" onClose={() => setSheet(null)}>
          <div className="mx-auto max-w-5xl">
            <div className="mb-2 text-sm font-medium tracking-wide text-ink-2">Launch rule on recorded purchase data (REES46, 1.6M sessions) · measured</div>
            {/* eslint-disable-next-line @next/next/no-img-element -- static chart, see docs/DECISIONS.md 14:30 */}
            <div className="mb-8 rounded-2xl border border-hairline p-5"><RaceChart height={360} /></div>
            <div className="mb-2 text-sm font-medium tracking-wide text-ink-2">Tests with our own agent buyers · 3 Dec · measured</div>
            {/* eslint-disable-next-line @next/next/no-img-element -- static chart from scripts/chart-agent-tests.py */}
            <img src="/agent-tests.png" alt="Price sweeps, what agents buy, and the SO-101 tree" className="mb-8 w-full rounded-2xl border border-hairline" />
          </div>
          <div className="mx-auto max-w-3xl">
            <BuyerFeed decisions={buyers.decisions} variants={view.variants} running={buyers.running} />
          </div>
        </Sheet>
        <Sheet open={sheet === "backtest"} title="Backtest on real launches (Keenable Time Machine, no hindsight)" onClose={() => setSheet(null)}>
          <div className="mx-auto max-w-4xl">
            <BacktestPanel data={backtest} />
          </div>
        </Sheet>
        <Sheet open={sheet === "challenge"} title="Can you beat Primordial? Real products, real conversion rates" onClose={() => setSheet(null)}>
          <Challenge />
        </Sheet>
        <Sheet open={sheet === "flow"} title="How it works · live" onClose={() => setSheet(null)}>
          <Flow d={flow} />
        </Sheet>
        <Sheet open={sheet === "results"} title="Results: what we measured today" onClose={() => setSheet(null)}>
          <div className="mx-auto max-w-5xl">
            <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
              {[
                ["$1,222", "average revenue from 2,000 visits, cosmetics shop", "tuned A/B test: $1,026 from the same visits. 19% to 24% more on all three datasets, visits simulated at recorded purchase rates"],
                [`${MEASURED.thompson_pooled_sharp.top3[0]}%`, "of runs end on a truly top-3 product", `${MEASURED.thompson_pooled_sharp.top3.join("% / ")}% on the three datasets; tuned A/B test: ${MEASURED.ab.top3.join("% / ")}%`],
                ["ρ 0.53", "ranks 19 real launches", "blind, via Keenable Time Machine; price alone 0.11; a plain LLM gets 0.49, so the first guess is a tie"],
                ["€49", "what our robot data sells for", "earned the most per agent visit of 15 versions; agents bought equally at €9 to €49, so the price is not validated"],
              ].map(([big, what, how]) => (
                <div key={big} className="rounded-2xl border border-hairline p-5">
                  <div className="text-5xl font-semibold tabular-nums tracking-tight">{big}</div>
                  <div className="mt-2 font-medium">{what}</div>
                  <div className="mt-1 text-sm text-ink-3">{how}</div>
                </div>
              ))}
            </div>
            <div className="mb-2 mt-8 text-sm font-medium tracking-wide text-ink-2">Launch rule on recorded purchase data · measured</div>
            {/* eslint-disable-next-line @next/next/no-img-element -- static chart */}
            <div className="mb-3 rounded-2xl border border-hairline p-5"><RaceChart height={360} /></div>
            <table className="mb-8 w-full text-left text-sm">
              <thead className="text-ink-3"><tr><th className="py-2 font-medium">Rule (2,000 visits, 3,000 trials)</th><th className="font-medium">Average revenue from 2,000 visits: cosmetics Oct / Nov / second shop</th><th className="font-medium">Final pick truly top 3: Oct / Nov / second shop</th></tr></thead>
              <tbody className="tabular-nums">
                {([["Pick 5 at random, no testing", [425, 462, 2833], MEASURED.random.top3], ["Launch the 5 most expensive, never learn", [666, 762, 4912], MEASURED.top_price.top3], ["A/B test, split tuned in hindsight", [1026, 1165, 8630], MEASURED.ab.top3], ["Primordial launch rule", [1222, 1438, 10663], MEASURED.thompson_pooled_sharp.top3], ["Best possible (perfect hindsight)", [1583, 1804, 15447], undefined]] as const).map(([name, usd, top3]) => (
                  <tr key={name} className="border-t border-hairline"><td className={`py-2 ${name === "Primordial launch rule" ? "font-semibold text-ink" : "text-ink-2"}`}>{name}</td><td>{usd.map((v) => `$${v.toLocaleString("en-US")}`).join(" / ")}</td><td>{top3 ? `${top3.join("% / ")}%` : ""}</td></tr>
                ))}
              </tbody>
            </table>
            <p className="-mt-6 mb-8 text-sm text-ink-3">Thompson sampling with posterior sharpening and a pooled prior, a standard method; sharpening tuned on cosmetics Oct only (Nov is a hold-out, the second shop not fully blind); visits simulated at recorded purchase rates (REES46); the app&apos;s rule is close to, not identical to, the tested one.</p>
            <div className="mb-2 text-sm font-medium tracking-wide text-ink-2">Tests with our own agent buyers · measured</div>
            {/* eslint-disable-next-line @next/next/no-img-element -- static chart */}
            <img src="/agent-tests.png" alt="Agent-buyer tests" className="mb-8 w-full rounded-2xl border border-hairline" />
            <div className="mb-2 text-sm font-medium tracking-wide text-ink-2">Honest limits</div>
            <ul className="list-disc space-y-1 pl-5 text-sm text-ink-2">
              <li>Thompson sampling, the method behind the launch rule, is standard, and so are its sharpening and pooled prior. What is ours is the simulation that chooses what to pilot, and the pilots that correct it.</li>
              <li>The test uses a close but not identical version of the app&apos;s launch rule (the app keeps 2 to 5 versions live, at least one visit each, in rounds of 16 to 20 visits), and simulated visits at each product&apos;s real conversion rate, not replayed sessions.</li>
              <li>The recorded-data test checks the launch rule. It does not check the AI&apos;s first guess: the shop&apos;s products have no descriptions to score.</li>
              <li>On first guesses we tie a plain LLM on the 19-launch backtest (0.53 against 0.49).</li>
              <li>Pilot buyers in this demo are AI agents. They buy 10 to 25 times more often than real shoppers, so we rescale to real-shopper level.</li>
              <li>No real-money sales yet. Sales in this demo are CREEM test-mode orders. The robot data pack is on sale on CREEM&apos;s live store.</li>
            </ul>
          </div>
        </Sheet>
        <Sheet open={sheet === "model"} title="The market twin learning from reality" onClose={() => setSheet(null)}>
          <div className="grid grid-cols-1 gap-12 lg:grid-cols-2">
            <div className="h-[340px]"><ErrorChart reports={view.reports} twinsTotal={view.twins.filter((t) => t.alive).length} /></div>
            {state && <TwinStrip key={treeId ?? "none"} twins={view.twins} generation={view.reports.reduce<number | undefined>((m, r) => Math.max(m ?? -1, r.generation), undefined)} />}
          </div>
        </Sheet>

        <div className="pointer-events-none fixed bottom-6 left-1/2 z-[60] flex -translate-x-1/2 flex-col items-center gap-2">
          {toasts.map((t) => (
            <div key={t.id} className={`rise pointer-events-auto rounded-full border border-hairline bg-card-2 px-5 py-2.5 text-base ${t.kind === "error" ? "text-death" : "text-ink"}`}>
              {t.msg}
            </div>
          ))}
        </div>
      </div>
    </MotionConfig>
  );
}

function BigNum({ value, fmt }: { value: number | null; fmt: (n: number) => string }) {
  const shown = useCountUp(value);
  const on = useBump(value == null ? null : fmt(value));
  return <div className="mb-1 text-6xl font-semibold tabular-nums tracking-[-0.04em]">{shown == null ? <span className="text-ink-3">–</span> : <span key={on} className={on ? "punch" : "digits inline-block"}>{fmt(shown)}</span>}</div>;
}

/** One product on sale: the row flashes green when a sale lands on it. */
function SaleRow({ sales, children }: { sales: number; children: React.ReactNode }) {
  const on = useBump(sales, 1400);
  return (
    <div className="relative -mx-2 flex items-center gap-3 border-b border-hairline px-2 py-2 last:border-b-0">
      {on > 0 && <span key={on} className="row-flash pointer-events-none absolute inset-0 rounded-lg" />}
      {children}
    </div>
  );
}
