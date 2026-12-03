"use client";
import { useMemo, useState } from "react";
import { useAppState } from "./useAppState";
import { useBuyers } from "./useBuyers";
import { Lineage } from "./Lineage";
import { ErrorChart } from "./ErrorChart";
import { LiveCards } from "./LiveCards";
import { FounderInput } from "./FounderInput";
import { BacktestPanel } from "./BacktestPanel";
import { useBacktest } from "./useBacktest";
import { Headline } from "./Headline";
import { Sheet } from "./Sheet";
import { MotionConfig } from "motion/react";
import { Planting } from "./Planting";
import { SPRING } from "./springs";
import { BuyerFeed } from "./BuyerFeed";
import { GenSummary, type GenResult } from "./GenSummary";
import { Button } from "./Button";
import { fmtEur } from "./Label";
import { buyRates, latestAgentVisits, type SimRun } from "./market";
import { realRate } from "@/world/real";
import { BuyerGrid, LaunchThis, MarketGrid, pickWinner } from "./Decision";
import { Loop } from "./Loop";
import { RaceChart } from "./RaceChart";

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
      reports: (state?.reports ?? []).filter((r) => r.tree_id === treeId),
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
  const winner = useMemo(() => pickWinner(view.variants, view.salesBy, view.viewsBy, view.allViews ? view.allSales / view.allViews : 0.3), [view]);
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

  const [sheet, setSheet] = useState<null | "forest" | "sale" | "model" | "results">(null);
  const lastReport = [...view.reports].sort((a, b) => b.generation - a.generation)[0];
  const live = view.variants.filter((v) => v.status === "live");

  return (
    <MotionConfig reducedMotion="user" transition={SPRING}>
      <div className="flex min-h-screen flex-col bg-ground text-ink">
        <header className="chrome sticky top-0 z-40 flex items-center gap-8 px-10 py-4">
          <div className="flex shrink-0 items-center gap-2.5">
            <span className="h-2.5 w-2.5 rounded-full bg-accent shadow-[0_0_14px_var(--accent)]" />
            <span className="text-xl font-semibold tracking-tight">Primordial</span>
          </div>
          <FounderInput onToast={toast} onStarted={() => setPicked(null)} onBusy={setPlanting} />
          <div className="flex shrink-0 items-center gap-3 text-sm text-ink-2">
            <button type="button" onClick={() => setSheet("results")} className="rounded-full border border-hairline px-4 py-1.5 font-medium text-ink transition-colors hover:border-[#3a3a40]">Proof</button>
            {error && <span className="text-death">offline</span>}
            {state && (
              <span className="flex items-center gap-1.5 rounded-full border border-hairline px-3 py-1 uppercase tracking-wider">
                <span className={`h-1.5 w-1.5 rounded-full ${state.mode === "live" ? "bg-sale" : "bg-ink-3"}`} />
                {state.mode}
              </span>
            )}
          </div>
        </header>

        <main className="mx-auto flex w-full max-w-[1400px] flex-1 flex-col gap-10 px-10 pb-8 pt-10">
          <div className="max-w-[1100px]">
            <h1 className="text-[64px] font-semibold leading-[1.02] tracking-[-0.035em]">Don&apos;t guess what to launch. Evolve it.</h1>
            <p className="mt-4 text-2xl leading-snug text-ink-2">Type a product idea. Primordial finds which version to launch and at what price, tested with real checkouts.</p>
          </div>

          <div className="relative">
            <Planting active={planting} />
            <GenSummary result={gen} />
            <Loop
              active={!tree && !planting ? null : stage === 0 ? 0 : stage === 3 ? 2 : 1}
              busy={planting || buyers.running || busy.has("gen")}
              facts={[
                tree ? `${view.variants.length} versions written` : "waiting for an idea",
                live.length ? `${live.length} on sale · ${view.totalSales} sold` : "nothing on sale yet",
                lastReport ? `round ${lastReport.generation + 1}: ${lastReport.cloned.length} winners, ${lastReport.killed.length} died` : "after buyers visit",
              ]}
              onOpen={(s) => setSheet(s === 0 ? "forest" : s === 1 ? "sale" : "model")}
            />
          </div>

          <section className="flex flex-wrap items-center gap-10 rounded-3xl border border-hairline bg-card px-9 py-7">
            <button type="button" onClick={() => setSheet("sale")} className="min-w-0 flex-1 text-left" title="See every version on sale and what buyers said">
              <div className="text-sm text-ink-3">{tree ? <>Idea: <span className="text-ink-2">{need?.text ?? tree.title}</span></> : "No idea yet"}</div>
              {winner ? (
                <div className="mt-2 flex flex-wrap items-baseline gap-x-5 gap-y-1">
                  <span className="eyebrow !text-accent">Launch this</span>
                  <span className="min-w-0 truncate text-3xl font-semibold tracking-tight">{winner.v.title}</span>
                  <span className="text-3xl font-semibold tabular-nums">{fmtEur(winner.v.price_cents)}</span>
                  <span className="text-lg text-ink-2">{Math.round(winner.sure * 100)}% sure it earns the most</span>
                </div>
              ) : (
                <div className="mt-2 text-3xl font-semibold tracking-tight text-ink-3">{tree ? "Send buyers to find the version to launch." : "Type an idea above to start."}</div>
              )}
            </button>
            {tree && (
              <div className="flex shrink-0 gap-3">
                <Button primary={nextIsBuyers} busy={busy.has("buyers") || buyers.running} onClick={() => run("buyers")} title="Agent buyers on 4 AI models visit the products on sale and pay with the CREEM test card">
                  {buyers.running ? "Buyers shopping…" : "Send buyers"}
                </Button>
                <Button primary={!nextIsBuyers} busy={busy.has("gen") || buyers.running} onClick={() => run("gen")} title="Sales pick the winners: losers die, winners get new versions">
                  {busy.has("gen") ? "Learning…" : "Next round"}
                </Button>
              </div>
            )}
          </section>

          <button type="button" onClick={() => setSheet("results")} className="press mt-auto self-start text-left text-lg text-ink-2 hover:text-ink">
            <span className="font-semibold text-ink">Proof:</span> on 1.6M real shop sessions, it earned 2.2× the revenue of launching on gut. <span className="text-ink-3">See results ↗</span>
          </button>
        </main>

        <Sheet open={sheet === "forest"} title="Imagine: every version, round by round" onClose={() => setSheet(null)}>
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
              <span className="text-sale">n sold = real purchases</span>
            </div>
            <Lineage variants={view.variants} salesBy={view.salesBy} viewsBy={view.viewsBy} />
          </div>
        </Sheet>
        <Sheet open={sheet === "sale"} title={`Sell for real · ${need?.text ?? ""}`} onClose={() => setSheet(null)}>
          <div className="mx-auto flex max-w-5xl flex-col gap-8">
            <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
              <div className="flex min-h-[220px] flex-col rounded-2xl border border-hairline p-6">
                <div className="mb-3 text-sm font-medium tracking-wide text-ink-2">Launch this</div>
                <LaunchThis pick={winner} />
              </div>
              <div className="flex min-h-[220px] flex-col rounded-2xl border border-hairline p-6">
                <div className="mb-3 text-sm font-medium tracking-wide text-ink-2">Buyer visits · one dot each, green bought</div>
                <BuyerGrid key={treeId ?? "none"} decisions={buyers.decisions} running={buyers.running} expected={live.length * 3} />
                {real != null && <div className="mt-3 text-sm text-ink-3" title="Level from 1.6M real shop sessions (REES46)">Agent buyers buy far more often than people. At real-shopper level: about {real} in 1,000 visits.</div>}
              </div>
            </div>
            <div>
              <div className="mb-3 flex items-center justify-between text-sm text-ink-2">
                <span>On sale now · ○ simulated vs ● real buy rate</span>
                <Button busy={busy.has("sim")} onClick={() => run("sim")} title="The simulated crowd (Verda) shops this generation">{busy.has("sim") ? "Simulating…" : "Simulate crowd"}</Button>
              </div>
              <LiveCards variants={view.variants} salesBy={view.salesBy} viewsBy={view.viewsBy} rates={view.rates} />
            </div>
            <div>
              <div className="mb-3 text-sm font-medium tracking-wide text-ink-2">What buyers said</div>
              <BuyerFeed decisions={buyers.decisions} variants={view.variants} running={buyers.running} />
            </div>
          </div>
        </Sheet>
        <Sheet open={sheet === "results"} title="Proof: what we measured today" onClose={() => setSheet(null)}>
          <div className="mx-auto max-w-5xl">
            <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
              {[
                ["2.2×", "revenue vs launching without testing", "same 2,000 real visits, real products (REES46, 1.6M sessions)"],
                ["91%", "final pick is a true top-3 product", "November data, with the prior fitted on October; no testing gets 52%"],
                ["ρ 0.53", "ranks 19 real launches", "blind, via Keenable Time Machine; price alone 0.11; 0 leaked pages"],
                ["€49", "price chosen for our robot data", "15 versions over 3 generations; 86% of robotics agents bought at €49"],
              ].map(([big, what, how]) => (
                <div key={big} className="rounded-2xl border border-hairline p-5">
                  <div className="text-5xl font-semibold tabular-nums tracking-tight">{big}</div>
                  <div className="mt-2 font-medium">{what}</div>
                  <div className="mt-1 text-sm text-ink-3">{how}</div>
                </div>
              ))}
            </div>
            <div className="mb-2 mt-8 text-sm font-medium tracking-wide text-ink-2">Impact on real purchase data · measured</div>
            <div className="mb-3 rounded-2xl border border-hairline p-5"><RaceChart height={360} /></div>
            <table className="mb-8 w-full text-left text-sm">
              <thead className="text-ink-3"><tr><th className="py-2 font-medium">Rule (100 visits a round, 20 rounds, 300 trials)</th><th className="font-medium">October: revenue, % of best possible</th><th className="font-medium">November (not seen before)</th><th className="font-medium">Electronics store (different shop)</th><th className="font-medium">Final pick truly top 3 (Oct / Nov / electronics)</th></tr></thead>
              <tbody className="tabular-nums">
                {[["Pick 5, no testing", "27%", "28%", "21%", "46% / 52% / 30%"], ["Usual rule: drop at 0 sales in 3 visits", "37%", "37%", "35%", "58% / 56% / 31%"], ["Primordial: the model decides", "59%", "59%", "41%", "89% / 91% / 78%"]].map((r) => (
                  <tr key={r[0]} className="border-t border-hairline"><td className={`py-2 ${r[0].startsWith("Primordial") ? "font-semibold text-ink" : "text-ink-2"}`}>{r[0]}</td><td>{r[1]}</td><td>{r[2]}</td><td>{r[3]}</td><td>{r[4]}</td></tr>
                ))}
              </tbody>
            </table>
            <div className="mb-2 text-sm font-medium tracking-wide text-ink-2">Tests with our own agent buyers · measured</div>
            {/* eslint-disable-next-line @next/next/no-img-element -- static chart */}
            <img src="/agent-tests.png" alt="Agent-buyer tests" className="mb-8 w-full rounded-2xl border border-hairline" />
            <div className="mb-2 text-sm font-medium tracking-wide text-ink-2">Backtest on {backtest?.n ?? 19} real launches (Keenable Time Machine, no hindsight)</div>
            <div className="mb-8"><BacktestPanel data={backtest} /></div>
            <div className="mb-2 text-sm font-medium tracking-wide text-ink-2">Honest limits</div>
            <ul className="list-disc space-y-1 pl-5 text-sm text-ink-2">
              <li>The real-data test checks the launch and kill rule. It does not check the AI&apos;s first guess: the shop&apos;s products have no descriptions to score.</li>
              <li>On first guesses we tie a plain LLM on the 19-launch backtest (0.53 against 0.49).</li>
              <li>Pilot buyers in this demo are AI agents. They buy 10 to 25 times more often than real shoppers, so we rescale to real-shopper level.</li>
              <li>No real-money sales yet. The robot data pack is on sale on CREEM&apos;s live store.</li>
            </ul>
          </div>
        </Sheet>
        <Sheet open={sheet === "model"} title="Learn: real sales correct the model" onClose={() => setSheet(null)}>
          <div className="flex flex-col gap-12">
            <Headline reports={heroErr.reports} from={heroErr.from} />
            <div className="grid grid-cols-1 gap-12 lg:grid-cols-2">
              <div className="h-[340px]"><ErrorChart reports={view.reports} twinsTotal={view.twins.filter((t) => t.alive).length} /></div>
              <div className="flex flex-col"><MarketGrid key={treeId ?? "none"} twins={view.twins} generation={lastReport?.generation} /></div>
            </div>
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
