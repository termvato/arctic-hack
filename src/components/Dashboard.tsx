"use client";
import { useMemo, useState } from "react";
import { useAppState } from "./useAppState";
import { useBuyers } from "./useBuyers";
import { Forest } from "./Forest";
import { ErrorChart } from "./ErrorChart";
import { TwinStrip } from "./TwinStrip";
import { LiveCards } from "./LiveCards";
import { FounderInput } from "./FounderInput";
import { BacktestPanel } from "./BacktestPanel";
import { HeroStats } from "./HeroStats";
import { useBacktest } from "./useBacktest";
import { MotionConfig } from "motion/react";
import { StageRail, type Stage } from "./StageRail";
import { Planting } from "./Planting";
import { SPRING } from "./springs";
import { BuyerFeed, latestRound } from "./BuyerFeed";
import { motion } from "motion/react";
import { GenSummary, type GenResult } from "./GenSummary";
import { Button } from "./Button";
import { Label } from "./Label";
import { buyRates, latestAgentVisits, simVisits, type SimRun } from "./market";

type Toast = { id: number; msg: string; kind: "error" | "ok" };

async function post<T>(url: string, body?: unknown): Promise<T> {
  const res = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
  const j = (await res.json().catch(() => ({}))) as T & { ok?: boolean; error?: string };
  if (!res.ok || j.ok === false) throw new Error(`${url}: ${j.error ?? `HTTP ${res.status}`}`);
  return j;
}

export function Dashboard() {
  const { state, error, updatedAt, fresh } = useAppState(2000);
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
      reports: (state?.reports ?? []).filter((r) => r.tree_id === treeId),
      twins: (state?.twins ?? []).filter((t) => t.tree_id === treeId),
      totalSales: variants.reduce((a, v) => a + (salesBy.get(v.id) ?? 0), 0),
      allSales: state?.sales.length ?? 0,
      allRevenue: (state?.sales ?? []).reduce((a, x) => a + x.amount_cents, 0),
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
  const visits = useMemo(() => [...simVisits(sim), ...agentVisits], [sim, agentVisits]);
  const agentBuys = agentVisits.filter((v) => v.buy).length;
  // Demo flow (docs/DEMO.md): Idea -> Launch (5 live) -> Buyers -> Evolve. The next click is the primary button.
  const liveIds = new Set(view.variants.filter((v) => v.status === "live").map((v) => v.id));
  const shopped = agentVisits.some((v) => liveIds.has(v.variant_id));
  const stage: Stage = planting || !tree ? 0 : buyers.running ? 2 : shopped ? 3 : 1;
  const nextIsBuyers = stage === 1;
  // Right column: Live cards or the Buyer feed. Follows the demo (Buyers while shopping and until the next generation);
  // a click overrides it until the stage changes.
  const [tabPick, setTabPick] = useState<{ tab: "live" | "buyers"; stage: Stage } | null>(null);
  const autoTab: "live" | "buyers" = stage >= 2 ? "buyers" : "live";
  const tab = tabPick && tabPick.stage === stage ? tabPick.tab : autoTab;
  const round = latestRound(buyers.decisions);
  const liveCount = view.variants.filter((v) => v.status === "live").length;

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

  return (
    <MotionConfig reducedMotion="user" transition={SPRING}>
    <div className="grid min-h-screen grid-cols-1 bg-ground text-ink lg:h-screen lg:grid-cols-[minmax(0,1fr)_440px] lg:grid-rows-[auto_auto_minmax(0,1fr)_215px]">
      <header className="chrome sticky top-0 z-40 flex flex-wrap items-center gap-6 border-b border-hairline px-10 py-4 lg:col-span-2 lg:flex-nowrap">
        <div className="flex shrink-0 items-baseline gap-3">
          <h1 className="text-2xl font-semibold tracking-tight">Primordial</h1>
          <span className="hidden text-sm text-ink-3 xl:inline">evolves tiny businesses against real buyers</span>
        </div>
        <FounderInput onToast={toast} onStarted={() => setPicked(null)} onBusy={setPlanting} />
        <div className="flex shrink-0 items-center gap-3 text-sm text-ink-2">
          {error && <span className="text-death">offline</span>}
          {state && (
            <span className="flex items-center gap-1.5 rounded-full border border-hairline bg-white px-3 py-1 uppercase tracking-wider">
              <span className={`h-1.5 w-1.5 rounded-full ${state.mode === "live" ? "bg-sale" : "bg-ink-3"}`} />
              {state.mode}
            </span>
          )}
          <span className="tabular-nums text-ink-3">{updatedAt ? new Date(updatedAt).toLocaleTimeString() : "…"}</span>
        </div>
      </header>

      <section className="border-b border-hairline px-10 py-5 lg:col-span-2">
        <HeroStats reports={heroErr.reports} errorFrom={heroErr.from} engines={round.engines} sales={view.allSales} revenueCents={view.allRevenue} visits={agentVisits.length} buys={agentBuys} backtest={backtest} />
      </section>

      <main className="flex h-[75vh] min-h-0 flex-col gap-3 px-10 pt-6 lg:h-auto">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
          <div className="min-w-0 flex-1">
            <div className="eyebrow mb-1.5">{tree ? `Branch · generation ${tree.generation}` : "No branch yet"}</div>
            <div className="title truncate">{need?.text ?? tree?.title ?? "Type an idea to plant the first branch"}</div>
            {tree && (
              <div className="mt-1 text-sm text-ink-2">
                {view.variants.length} variants · {view.totalSales} sold
                <Label kind="measured" />
                {buyers.running && <span className="text-accent"> · buyers shopping…</span>}
              </div>
            )}
          </div>
          {tree && (
            <div className="flex gap-2">
              <Button primary={nextIsBuyers} busy={busy.has("buyers") || buyers.running} onClick={() => run("buyers")} title="POST /api/buyers: Claude agent buyers visit the live variants">
                {buyers.running ? "Shopping…" : "Send buyers"}
              </Button>
              <Button primary={!nextIsBuyers} busy={busy.has("gen") || buyers.running} onClick={() => run("gen")} title="POST /api/trees/:id/generation: kill wrong twins, mutate winners">
                {busy.has("gen") ? "Evolving…" : "Next generation"}
              </Button>
            </div>
          )}
        </div>
        <StageRail stage={stage} active={planting || buyers.running || busy.has("gen")} />
        <div className="flex flex-wrap gap-x-5 gap-y-1 text-sm text-ink-2">
          <span><Dot c="border border-ink-3 bg-white" /> variant</span>
          <span><Dot c="border-[3px] border-accent bg-white" /> live</span>
          <span><Dot c="bg-accent" /> winner</span>
          <span><Dot c="bg-sale" /> sale</span>
          <span><Dot c="bg-death" /> died</span>
          <span><Dot c="bg-[#8e8e93]" small /> buyer</span>
        </div>
        <div className="relative min-h-0 flex-1">
          <Planting active={planting} />
          <GenSummary result={gen} />
          <Forest trees={state?.trees ?? []} needs={state?.needs ?? []} variants={view.all} salesBy={view.salesBy} selectedId={treeId} fresh={fresh} visits={visits} onSelect={setPicked} />
        </div>
      </main>

      <aside className="flex max-h-[90vh] min-h-0 flex-col gap-3 border-t border-hairline px-8 pt-5 lg:max-h-none lg:border-t-0 lg:border-l">
        <div className="flex items-center justify-between gap-3">
          <div className="flex rounded-full border border-hairline bg-white p-1" role="tablist" aria-label="Right panel">
            {(
              [
                ["live", "Live", `${liveCount}`],
                ["buyers", "Buyers", round.visits ? `${round.buys}/${round.visits}` : "–"],
              ] as const
            ).map(([id, label, count]) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={tab === id}
                onClick={() => setTabPick({ tab: id, stage })}
                className={`press relative rounded-full px-4 py-1.5 text-base ${tab === id ? "text-ink" : "text-ink-2 hover:text-ink"}`}
              >
                {tab === id && <motion.span layoutId="aside-tab" className="absolute inset-0 rounded-full bg-[#ececf0]" />}
                <span className="relative flex items-center gap-2 font-medium">
                  {id === "buyers" && buyers.running && <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-accent" />}
                  {label}
                  <span className="tabular-nums text-ink-3">{count}</span>
                </span>
              </button>
            ))}
          </div>
          {tree && tab === "live" && (
            <Button busy={busy.has("sim")} title={`POST /api/sim: the simulated crowd shops the current generation (○ simulated vs ● real buy rate on each card)${sim ? ` · last run: ${new Set(sim.per_persona.map((p) => p.persona_id)).size} personas, ${sim.backend}` : ""}`} onClick={() => run("sim")}>
              {busy.has("sim") ? "Simulating…" : "Simulate"}
            </Button>
          )}
        </div>
        {tab === "live" ? (
          <>
            <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden">
              <LiveCards variants={view.variants} salesBy={view.salesBy} viewsBy={view.viewsBy} rates={view.rates} />
            </div>
          </>
        ) : (
          <div className="flex min-h-0 flex-1 flex-col">
            <BuyerFeed decisions={buyers.decisions} variants={view.variants} running={buyers.running} />
          </div>
        )}
      </aside>

      <section className="grid min-h-0 grid-cols-1 gap-12 border-t border-hairline px-10 py-5 lg:col-span-2 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,1fr)]">
        <ErrorChart reports={view.reports} twinsTotal={view.twins.filter((t) => t.alive).length} />
        {state ? <TwinStrip key={treeId ?? "none"} twins={view.twins} generation={view.reports.reduce<number | undefined>((m, r) => Math.max(m ?? -1, r.generation), undefined)} /> : <div />}
        <BacktestPanel data={backtest} />
      </section>

      <div className="pointer-events-none fixed bottom-6 left-1/2 z-50 flex -translate-x-1/2 flex-col items-center gap-2">
        {toasts.map((t) => (
          <div key={t.id} className={`rise pointer-events-auto rounded-full bg-ink px-5 py-2.5 text-base shadow-[0_8px_30px_rgba(0,0,0,0.12)] ${t.kind === "error" ? "text-[#ff6961]" : "text-white"}`}>
            {t.msg}
          </div>
        ))}
      </div>
    </div>
    </MotionConfig>
  );
}

function Dot({ c, small }: { c: string; small?: boolean }) {
  return <span className={`inline-block rounded-full align-middle ${small ? "h-2.5 w-2.5" : "h-3.5 w-3.5"} ${c}`} />;
}
