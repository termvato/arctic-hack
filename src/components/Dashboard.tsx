"use client";
import { useMemo, useState } from "react";
import { useAppState } from "./useAppState";
import { Forest } from "./Forest";
import { ErrorChart } from "./ErrorChart";
import { TwinStrip } from "./TwinStrip";
import { LiveCards } from "./LiveCards";
import { FounderInput } from "./FounderInput";
import { Label } from "./Label";

type Toast = { id: number; msg: string; kind: "error" | "ok" };

export function Dashboard() {
  const { state, error, updatedAt, fresh } = useAppState(2000);
  const [picked, setPicked] = useState<string | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);

  const toast = (msg: string, kind: Toast["kind"]) => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t, { id, msg, kind }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 6000);
  };

  const trees = useMemo(() => [...(state?.trees ?? [])].sort((a, b) => b.created_at.localeCompare(a.created_at)), [state]);
  // Follow the newest tree unless the user clicked a branch that still exists.
  const tree = trees.find((t) => t.id === picked) ?? trees[0];
  const treeId = tree?.id;

  const view = useMemo(() => {
    const all = state?.variants ?? [];
    const variants = all.filter((v) => v.tree_id === treeId);
    const salesBy = new Map<string, number>();
    for (const s of state?.sales ?? []) salesBy.set(s.variant_id, (salesBy.get(s.variant_id) ?? 0) + 1);
    const viewsBy = new Map<string, number>();
    for (const e of state?.exposures ?? []) viewsBy.set(e.variant_id, (viewsBy.get(e.variant_id) ?? 0) + e.views);
    return {
      all,
      variants,
      salesBy,
      viewsBy,
      reports: (state?.reports ?? []).filter((r) => r.tree_id === treeId),
      twins: (state?.twins ?? []).filter((t) => t.tree_id === treeId),
      totalSales: variants.reduce((a, v) => a + (salesBy.get(v.id) ?? 0), 0),
    };
  }, [state, treeId]);

  return (
    <div className="grid min-h-screen grid-cols-1 gap-3 lg:h-screen lg:grid-cols-[minmax(0,1fr)_340px] lg:grid-rows-[auto_minmax(0,1fr)_230px] bg-zinc-950 p-3 text-zinc-100">
      <header className="flex flex-wrap items-center gap-4 lg:col-span-2 lg:flex-nowrap">
        <h1 className="text-2xl font-black tracking-tight">
          <span className="text-emerald-400">Primordial</span>
        </h1>
        <span className="hidden text-sm text-zinc-400 2xl:inline">evolve in sim, test in reality, fix the sim</span>
        <FounderInput onToast={toast} onStarted={() => setPicked(null)} />
        <div className="flex shrink-0 items-center gap-3 text-sm">
          {error && <span className="rounded bg-red-900/60 px-2 py-0.5 text-red-200">state offline: {error}</span>}
          {state && (
            <span className={`rounded px-2 py-0.5 font-mono uppercase ${state.mode === "live" ? "bg-emerald-900/60 text-emerald-200" : "bg-zinc-800 text-zinc-300"}`}>
              {state.mode}
            </span>
          )}
          <span className="font-mono text-zinc-500">{updatedAt ? new Date(updatedAt).toLocaleTimeString() : "loading…"}</span>
        </div>
      </header>

      <main className="flex h-[70vh] min-h-0 flex-col gap-2 lg:h-auto rounded-2xl border border-zinc-800 bg-zinc-900/30 p-4">
        <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
          <h2 className="text-xl font-bold">{tree ? tree.title : "The tree of ideas"}</h2>
          <span className="text-sm text-zinc-400">
            {trees.length} {trees.length === 1 ? "branch" : "branches"}
          </span>
          <span className="ml-auto text-sm text-zinc-300">
            selected: {view.variants.length} variants · {view.totalSales} sales<Label kind="measured" />
          </span>
        </div>
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-zinc-400">
          <span>
            card: price<Label kind="cited" /> · p_buy<Label kind="modelled" /> · sales<Label kind="measured" />
          </span>
          <span><span className="text-zinc-300">■</span> sim: world model only</span>
          <span><span className="text-amber-400">■</span> live on CREEM</span>
          <span><span className="text-emerald-400">■</span> winner: real sales, gets children</span>
          <span><span className="text-red-400">■</span> dead: pruned</span>
          <span><span className="text-zinc-300">×3</span> folded siblings (hover)</span>
          <span className="text-zinc-500">click a branch to select it</span>
        </div>
        <div className="min-h-0 flex-1">
          <Forest
            trees={state?.trees ?? []}
            needs={state?.needs ?? []}
            variants={view.all}
            salesBy={view.salesBy}
            selectedId={treeId}
            fresh={fresh}
            onSelect={setPicked}
          />
        </div>
      </main>

      <aside className="flex max-h-[80vh] min-h-0 flex-col gap-3 lg:max-h-none rounded-2xl border border-zinc-800 bg-zinc-900/50 p-4">
        <div className="flex items-baseline justify-between">
          <h2 className="truncate text-lg font-bold text-amber-300">Live now: scan to buy</h2>
          <span className="text-xs text-zinc-400">CREEM test card</span>
        </div>
        <div className="min-h-0 flex-1 overflow-auto pr-1">
          <LiveCards variants={view.variants} salesBy={view.salesBy} viewsBy={view.viewsBy} />
        </div>
      </aside>

      <section className="grid min-h-0 grid-cols-1 gap-6 lg:col-span-2 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] rounded-2xl border border-zinc-800 bg-zinc-900/50 p-4">
        <ErrorChart reports={view.reports} twinsTotal={view.twins.length} />
        <TwinStrip twins={view.twins} />
      </section>

      <div className="pointer-events-none fixed bottom-4 left-1/2 z-50 flex -translate-x-1/2 flex-col gap-2">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`toast pointer-events-auto rounded-lg px-4 py-3 text-sm shadow-xl ${t.kind === "error" ? "bg-red-600 text-white" : "bg-emerald-600 text-white"}`}
          >
            {t.msg}
          </div>
        ))}
      </div>
    </div>
  );
}
