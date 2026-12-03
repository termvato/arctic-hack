"use client";
import { useMemo, useState } from "react";
import { useAppState } from "./useAppState";
import { FamilyTree } from "./FamilyTree";
import { ErrorChart } from "./ErrorChart";
import { TwinStrip } from "./TwinStrip";
import { LiveCards } from "./LiveCards";
import { FounderInput } from "./FounderInput";
import { Label } from "./Label";

type Toast = { id: number; msg: string; kind: "error" | "ok" };

export function Dashboard() {
  const { state, error, updatedAt } = useAppState(2000);
  const [picked, setPicked] = useState<string | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);

  const toast = (msg: string, kind: Toast["kind"]) => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t, { id, msg, kind }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 6000);
  };

  const trees = useMemo(() => [...(state?.trees ?? [])].sort((a, b) => b.created_at.localeCompare(a.created_at)), [state]);
  // Follow the newest tree unless the user picked one that still exists.
  const tree = trees.find((t) => t.id === picked) ?? trees[0];
  const treeId = tree?.id;

  const view = useMemo(() => {
    const variants = (state?.variants ?? []).filter((v) => v.tree_id === treeId);
    const ids = new Set(variants.map((v) => v.id));
    const salesBy = new Map<string, number>();
    for (const s of state?.sales ?? []) if (ids.has(s.variant_id)) salesBy.set(s.variant_id, (salesBy.get(s.variant_id) ?? 0) + 1);
    const viewsBy = new Map<string, number>();
    for (const e of state?.exposures ?? []) if (ids.has(e.variant_id)) viewsBy.set(e.variant_id, (viewsBy.get(e.variant_id) ?? 0) + e.views);
    return {
      variants,
      salesBy,
      viewsBy,
      reports: (state?.reports ?? []).filter((r) => r.tree_id === treeId),
      twins: (state?.twins ?? []).filter((t) => t.tree_id === treeId),
      need: (state?.needs ?? []).find((n) => n.tree_id === treeId),
      totalSales: [...salesBy.values()].reduce((a, b) => a + b, 0),
    };
  }, [state, treeId]);

  return (
    <div className="grid h-screen grid-cols-[280px_minmax(0,1fr)_350px] grid-rows-[auto_minmax(0,1fr)_250px] gap-3 bg-zinc-950 p-3 text-zinc-100">
      <header className="col-span-3 flex items-center gap-4">
        <h1 className="text-2xl font-black tracking-tight">
          <span className="text-emerald-400">Primordial</span>
        </h1>
        <span className="text-sm text-zinc-400">evolve in sim, test in reality, fix the sim</span>
        <div className="ml-auto flex items-center gap-3 text-sm">
          {error && <span className="rounded bg-red-900/60 px-2 py-0.5 text-red-200">state offline: {error}</span>}
          {state && (
            <span className={`rounded px-2 py-0.5 font-mono uppercase ${state.mode === "live" ? "bg-emerald-900/60 text-emerald-200" : "bg-zinc-800 text-zinc-300"}`}>
              {state.mode}
            </span>
          )}
          <span className="font-mono text-zinc-500">{updatedAt ? new Date(updatedAt).toLocaleTimeString() : "loading…"}</span>
        </div>
      </header>

      <aside className="flex min-h-0 flex-col gap-5 overflow-auto rounded-2xl border border-zinc-800 bg-zinc-900/50 p-4">
        <FounderInput onToast={toast} onStarted={() => setPicked(null)} />
        <div className="flex flex-col gap-2">
          <div className="text-sm font-semibold uppercase tracking-wider text-zinc-400">Trees</div>
          {trees.length === 0 && <div className="text-sm text-zinc-500">No trees yet.</div>}
          {trees.map((t) => (
            <button
              key={t.id}
              onClick={() => setPicked(t.id)}
              className={`rounded-lg border px-3 py-2 text-left text-sm transition ${t.id === treeId ? "border-emerald-500 bg-emerald-950/40" : "border-zinc-800 hover:border-zinc-600"}`}
            >
              <div className="font-semibold">{t.title}</div>
              <div className="text-xs text-zinc-400">
                {t.origin} · generation {t.generation}
              </div>
            </button>
          ))}
        </div>
        <div className="mt-auto flex flex-col gap-1 text-xs text-zinc-400">
          <div className="font-semibold uppercase tracking-wider">Legend</div>
          <div><span className="text-zinc-300">■</span> sim: scored by the world model only</div>
          <div><span className="text-amber-400">■</span> live: on CREEM with a checkout link</div>
          <div><span className="text-emerald-400">■</span> winner: real sales, gets children</div>
          <div><span className="text-red-400">■</span> dead: no sales, pruned</div>
          <div className="mt-1">
            <Label kind="measured" /> real views and sales <Label kind="modelled" /> world model <Label kind="cited" /> from a source link
          </div>
        </div>
      </aside>

      <main className="flex min-h-0 flex-col gap-2 rounded-2xl border border-zinc-800 bg-zinc-900/30 p-4">
        <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
          <h2 className="text-xl font-bold">{tree?.title ?? "Family tree"}</h2>
          {view.need && <span className="truncate text-sm italic text-zinc-400">“{view.need.text}”</span>}
          <span className="ml-auto text-sm text-zinc-300">
            {view.variants.length} variants · {view.totalSales} sales<Label kind="measured" />
          </span>
        </div>
        <div className="text-xs text-zinc-500">
          node: price<Label kind="cited" /> · p_buy<Label kind="modelled" /> · sales<Label kind="measured" />
        </div>
        <div className="min-h-0 flex-1">
          <FamilyTree variants={view.variants} salesBy={view.salesBy} />
        </div>
      </main>

      <aside className="flex min-h-0 flex-col gap-3 rounded-2xl border border-zinc-800 bg-zinc-900/50 p-4">
        <div className="flex items-baseline justify-between">
          <h2 className="text-lg font-bold text-amber-300">Live now: scan to buy</h2>
          <span className="text-xs text-zinc-400">CREEM test card</span>
        </div>
        <div className="min-h-0 flex-1 overflow-auto pr-1">
          <LiveCards variants={view.variants} salesBy={view.salesBy} viewsBy={view.viewsBy} />
        </div>
      </aside>

      <section className="col-span-3 grid min-h-0 grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] gap-6 rounded-2xl border border-zinc-800 bg-zinc-900/50 p-4">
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
