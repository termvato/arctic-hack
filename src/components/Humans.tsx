"use client";
// Synthetic humans: the panel behind "Human market: modelled". One dot per synthetic person, three of their own
// answers, and the calibrated estimate per version. Method and the sim-to-real check: docs/SYNTHETIC_HUMANS.md.
// Data: GET/POST /api/humans (src/sim-buyers). Nothing here is an order: synthetic humans are modelled.
import { useEffect, useRef, useSyncExternalStore } from "react";
import { Tile } from "./Tile";
import { byPosition, CALIBRATION, estimate, humanMarket, threeReasons, type HumanMarket, type PanelFile } from "@/sim-buyers/humanMath";

type Entry = { panel: PanelFile | null; fresh: boolean; can_run: boolean; busy: boolean; error: string | null };
type Answer = { ok: boolean; panel?: PanelFile | null; fresh?: boolean; can_run?: boolean; error?: string };

// One fetch per idea, shared by the tile and the Launch card.
const store = new Map<string, Entry>();
const asked = new Set<string>();
const subs = new Set<() => void>();
const put = (id: string, e: Partial<Entry>) => {
  store.set(id, { panel: null, fresh: false, can_run: false, busy: false, error: null, ...store.get(id), ...e });
  subs.forEach((f) => f());
};
const take = (id: string, j: Answer, busy = false) => put(id, j.ok ? { panel: j.panel ?? null, fresh: !!j.fresh, can_run: !!j.can_run, busy, error: null } : { busy, error: j.error ?? "failed" });

async function fetchPanel(id: string, also = "") {
  try {
    take(id, (await (await fetch(`/api/humans?tree_id=${encodeURIComponent(id)}${also ? `&also=${encodeURIComponent(also)}` : ""}`)).json()) as Answer);
  } catch (e) {
    put(id, { error: String(e) });
  }
}
export async function runHumans(id: string, also = "") {
  if (store.get(id)?.busy) return;
  put(id, { busy: true });
  try {
    take(id, (await (await fetch("/api/humans", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ tree_id: id, also: also ? [also] : [] }) })).json()) as Answer);
  } catch (e) {
    put(id, { busy: false, error: String(e) });
  }
}

export function useHumans(treeId: string | null | undefined): Entry | null {
  useEffect(() => {
    if (treeId && !asked.has(treeId)) {
      asked.add(treeId);
      void fetchPanel(treeId);
    }
  }, [treeId]);
  return useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => (treeId ? store.get(treeId) ?? null : null), () => null);
}

/** The human-market number for one version: synthetic humans as a capped prior, then the pilot's ranking. */
export function useHumanMarket(v: { id: string; tree_id: string; price_cents: number } | null | undefined, pilotRate: number | null, pilotVisits: number): HumanMarket | null {
  const e = useHumans(v?.tree_id);
  if (!v) return null;
  // A recorded (fixture) panel is about another idea; a panel that did not see this version at this price says nothing about it.
  const seen = e?.panel && e.panel.origin !== "recorded" && e.panel.versions.some((x) => x.id === v.id && x.price_cents === v.price_cents);
  const est = seen ? estimate(e!.panel!.rows, v) : null;
  return humanMarket(est, pilotRate, pilotVisits);
}

const DOT = { buy: "var(--sale)", consider: "#ffd60a", pass: "#3a3a40" } as const;
const eur = (cents: number) => `€${(cents / 100).toLocaleString("en-US", { maximumFractionDigits: cents % 100 ? 2 : 0 })}`;
const num = (x: number) => (x >= 10 ? x.toFixed(0) : x.toFixed(1));

export function Humans({ treeId, leaderId, shelfKey, className = "", i = 0 }: { treeId: string | null; leaderId?: string; shelfKey?: string; className?: string; i?: number }) {
  const e = useHumans(treeId);
  const auto = useRef<string | null>(null);
  // Live mode: run the panel once per shelf (when the versions on sale change), without being asked.
  useEffect(() => {
    if (!treeId || !e || e.busy || e.error || !e.can_run) return;
    const key = `${treeId}:${shelfKey ?? ""}:${leaderId ?? ""}`;
    if (auto.current === key) return;
    // The panel must have seen everything on the shelf and the Launch card's leader (which can be an earlier winner).
    const vs = e.panel?.versions ?? [];
    const onShelf = (shelfKey ? shelfKey.split(",") : []).every((k) => vs.some((v) => `${v.id}:${v.price_cents}` === k));
    if (e.panel && e.panel.origin !== "recorded" && onShelf && (!leaderId || vs.some((v) => v.id === leaderId))) return;
    auto.current = key;
    void runHumans(treeId, leaderId);
  }, [treeId, shelfKey, leaderId, e]);

  const title = "Synthetic humans · human market, modelled";
  if (!treeId) return null;
  const p = e?.panel;
  if (!p || !p.rows.length)
    return (
      <Tile className={className} title={title} i={i}>
        <div className="flex min-h-[100px] items-center text-sm text-ink-3">{e?.error ? `No panel: ${e.error}` : e?.busy ? "120 synthetic people are looking at the versions on sale…" : e && !e.can_run ? "Nothing on the shelf yet." : "Loading the panel…"}</div>
      </Tile>
    );

  const cal = p.origin === "recorded" ? p.calibration : CALIBRATION; // the current fit, not the one stored with an older run
  const ests = p.versions.map((v) => ({ v, est: estimate(p.rows, v, cal) })).filter((x) => x.est).sort((a, b) => b.est!.revenue_per_1000_cents.mid - a.est!.revenue_per_1000_cents.mid);
  const buys = p.rows.filter((r) => r.decision === "buy").length, considers = p.rows.filter((r) => r.decision === "consider").length;
  const dots = [...p.rows].sort((a, b) => "buy consider pass".indexOf(a.decision) - "buy consider pass".indexOf(b.decision));
  const quotes = threeReasons(p.rows);
  const pos = byPosition(p.rows);
  const out = p.rows.filter((r) => !r.in_market).length;

  return (
    <Tile className={className} title={title} i={i}>
      {p.origin === "recorded" && <div className="mb-3 rounded-lg border border-hairline px-3 py-2 text-xs text-ink-3">Recorded run (fixture mode): the panel&apos;s answers for “{p.idea}”, not for the idea on screen. In live mode the panel looks at your versions.</div>}
      {p.origin !== "recorded" && e?.busy && <div className="mb-3 text-xs text-ink-3">The versions on sale changed: the panel is looking again…</div>}
      <div className="grid grid-cols-12 gap-x-8 gap-y-5">
        <div className="col-span-12 lg:col-span-5">
          <div className="flex items-baseline gap-2">
            <span className="text-5xl font-semibold tabular-nums tracking-tight text-ink">{p.n}</span>
            <span className="text-sm text-ink-2">synthetic people saw the shelf · <span className="text-sale">{buys} bought</span> · <span style={{ color: DOT.consider }}>{considers} considering</span> · {p.n - buys - considers} left</span>
          </div>
          <div className="mt-3 flex flex-wrap gap-[5px]" aria-label="One dot per synthetic person">
            {dots.map((r) => (
              <span key={r.human_id} title={`${r.backstory}\n\n“${r.reason}”`} className="h-2.5 w-2.5 rounded-full" style={r.in_market ? { background: DOT[r.decision] } : { border: `1px solid ${r.decision === "pass" ? "#4a4a50" : DOT[r.decision]}` }} />
            ))}
          </div>
          <div className="mt-2 text-xs text-ink-3">Filled dot: belongs to one of the idea&apos;s buyer types. Ring: not in the market ({out} of {p.n}); most visitors to a page are not.</div>
          <table className="mt-4 w-full text-sm">
            <thead><tr className="text-left text-xs text-ink-3"><th className="pb-1 font-normal">Version</th><th className="pb-1 text-right font-normal">Price</th><th className="pb-1 text-right font-normal">Bought</th><th className="pb-1 text-right font-normal">Human sales per 1,000</th></tr></thead>
            <tbody>
              {ests.slice(0, 5).map(({ v, est }) => (
                <tr key={v.id} className="border-t border-hairline">
                  <td className="max-w-0 truncate py-1.5 pr-2 text-ink-2" title={v.title}>{v.title}</td>
                  <td className="py-1.5 text-right tabular-nums text-ink-2">{eur(v.price_cents)}</td>
                  <td className="py-1.5 text-right tabular-nums text-ink-3">{est!.buy}/{est!.n}</td>
                  <td className="py-1.5 text-right tabular-nums text-ink">{num(est!.per_1000.sales)} <span className="text-xs text-ink-3">({num(est!.per_1000.lo)}–{num(est!.per_1000.hi)})</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="col-span-12 flex flex-col gap-2 lg:col-span-7">
          <div className="text-sm text-ink-2">In their own words</div>
          {quotes.map((r) => (
            <div key={r.human_id} className="rounded-xl border border-hairline px-3 py-2">
              <div className="text-sm leading-snug text-ink">“{r.reason}”</div>
              <div className="mt-1 text-xs text-ink-3"><span style={{ color: DOT[r.decision] === DOT.pass ? "var(--ink-2)" : DOT[r.decision] }}>{r.decision === "buy" ? "bought" : r.decision === "consider" ? "considering" : "left"}</span>{r.price_cents ? ` · ${eur(r.price_cents)}, shown ${r.position}${["st", "nd", "rd"][r.position! - 1] ?? "th"}` : ""} · {r.backstory}</div>
            </div>
          ))}
          {pos.length > 1 && <div className="text-xs text-ink-3">Shelf order is shuffled per person. Picked by position: {pos.map((x) => `${x.position}: ${x.chosen}`).join(" · ")}.</div>}
        </div>
      </div>
      <div className="mt-4 border-t border-hairline pt-3 text-xs leading-relaxed text-ink-3">
        Modelled, not measured: synthetic humans, calibrated to recorded shop data ({cal.fitted_on}). In the human-market prediction each version&apos;s result is <span className="text-ink-2">worth {cal.prior_visits} visits of evidence</span>: {cal.prior_reason}. Pilot results outweigh it after that many visits. Synthetic humans are never counted as orders or revenue.{" "}
        {cal.held_out_ratio !== null && <>Held-out check: predicted buy rate ×{cal.held_out_ratio.toFixed(2)} of the recorded one (median). {cal.shape_transfers ? "The price response transfers." : "The price response does not transfer reliably."}</>}
      </div>
    </Tile>
  );
}
