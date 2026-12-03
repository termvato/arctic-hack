"use client";
// Reward moments and ambient life (3 Dec, Vato: "something going on at all times").
// Rule: every number and every event here is real state (sales, buyer decisions, generation reports).
// Animations only decorate events that happened; ambient motion (sheen, ping) claims nothing.
import { useEffect, useMemo, useRef, useState } from "react";
import type { AgentDecision } from "@/buyers/agent";
import type { GenerationReport, Sale, Variant } from "@/contracts";
import { fmtEur } from "./Label";
import { useCountUp } from "./useCountUp";

/** True for `ms` after `value` changes while the screen is watched (never on mount). State is set only in timers. */
export function useBump(value: unknown, ms = 700): number {
  const [n, setN] = useState(0);
  const prev = useRef(value);
  useEffect(() => {
    if (Object.is(prev.current, value)) return;
    prev.current = value;
    const a = setTimeout(() => setN((x) => x + 1), 0);
    return () => clearTimeout(a);
  }, [value]);
  const [on, setOn] = useState(0);
  useEffect(() => {
    if (!n) return;
    const a = setTimeout(() => setOn(n), 0), b = setTimeout(() => setOn(0), ms);
    return () => { clearTimeout(a); clearTimeout(b); };
  }, [n, ms]);
  return on;
}

/** A number that punches (scale + green flash) whenever its real value goes up. */
export function Punch({ value, children, className = "" }: { value: number; children: React.ReactNode; className?: string }) {
  const on = useBump(value);
  return <span key={on} className={`${on ? "punch" : "inline-block"} ${className}`}>{children}</span>;
}

/** "{n} sold" for one product. When n goes up while watched, the count punches and a +€ coin floats up per new sale. */
export function Sold({ n, priceCents, className = "" }: { n: number; priceCents: number; className?: string }) {
  const prev = useRef(n);
  const [coins, setCoins] = useState<{ id: number; d: number }[]>([]);
  useEffect(() => {
    const add = Math.min(5, n - prev.current);
    prev.current = n;
    if (add <= 0) return;
    const base = Date.now();
    const fresh = Array.from({ length: add }, (_, i) => ({ id: base + i, d: i * 160 }));
    const a = setTimeout(() => setCoins((c) => [...c, ...fresh]), 0);
    const b = setTimeout(() => setCoins((c) => c.filter((x) => !fresh.includes(x))), 1700 + add * 160);
    return () => { clearTimeout(a); clearTimeout(b); };
  }, [n]);
  return (
    <span className={`relative inline-block ${className}`}>
      <Punch value={n}>{n} sold</Punch>
      {coins.map((c) => <span key={c.id} className="coin right-0 top-0" style={{ ["--d" as string]: `${c.d}ms` }}>+{fmtEur(priceCents)}</span>)}
    </span>
  );
}

const COLORS = ["#30d158", "#2997ff", "#ff9f0a", "#bf5af2", "#ffd60a", "#ff375f"];
/** One confetti burst each time `fire` turns true (the autopilot found its winner). */
export function Confetti({ fire }: { fire: boolean }) {
  const [burst, setBurst] = useState(0);
  const was = useRef(fire);
  useEffect(() => {
    const rising = fire && !was.current;
    was.current = fire;
    if (!rising) return;
    const a = setTimeout(() => setBurst((x) => x + 1), 0), b = setTimeout(() => setBurst(0), 2400);
    return () => { clearTimeout(a); clearTimeout(b); };
  }, [fire]);
  if (!burst) return null;
  return (
    <div key={burst} className="pointer-events-none absolute inset-0 z-40 overflow-visible" aria-hidden>
      {Array.from({ length: 44 }, (_, i) => {
        const a = (i / 44) * Math.PI * 2 + (i % 3) * 0.21, r = 120 + ((i * 53) % 150);
        return <span key={i} className="confetti" style={{ background: COLORS[i % COLORS.length], ["--x" as string]: `${Math.cos(a) * r}px`, ["--y" as string]: `${Math.sin(a) * r * 0.75 + 60}px`, ["--r" as string]: `${(i % 2 ? 1 : -1) * (360 + i * 17)}deg`, ["--d" as string]: `${(i % 6) * 35}ms` }} />;
      })}
    </div>
  );
}

type Ev = { key: string; at: string; tone: "sale" | "pass" | "gen"; text: string };

/** The live strip under the header: this idea's test-mode revenue (rolls up and punches on each sale), a streak badge
 * when several sales land close together, and a ticker of the most recent real events. */
export function Ticker({ decisions, sales, variants, reports, running }: { decisions: AgentDecision[]; sales: Sale[]; variants: Variant[]; reports: GenerationReport[]; running: boolean }) {
  const byId = useMemo(() => new Map(variants.map((v) => [v.id, v])), [variants]);
  const mine = useMemo(() => sales.filter((s) => byId.has(s.variant_id)), [sales, byId]);
  const revenue = mine.reduce((a, s) => a + s.amount_cents, 0);
  const shown = useCountUp(revenue / 100);

  // Streak: sales that arrived while the screen is watched, within 8 s of each other. Real arrivals only.
  // Switching to another idea changes the count without any new order: that resets the baseline and is never a streak.
  const treeKey = variants[0]?.tree_id ?? "";
  const seen = useRef({ tree: treeKey, n: mine.length });
  const [streak, setStreak] = useState(0);
  useEffect(() => {
    const same = seen.current.tree === treeKey;
    const add = same ? mine.length - seen.current.n : 0;
    seen.current = { tree: treeKey, n: mine.length };
    if (!same) { const z = setTimeout(() => setStreak(0), 0); return () => clearTimeout(z); }
    if (add <= 0) return;
    const a = setTimeout(() => setStreak((x) => x + add), 0), b = setTimeout(() => setStreak(0), 8000);
    return () => { clearTimeout(a); clearTimeout(b); };
  }, [mine.length, treeKey]);

  const events = useMemo(() => {
    const ev: Ev[] = [];
    decisions.forEach((d, i) => {
      if (d.reason.startsWith("error:")) return;
      const v = byId.get(d.variant_id);
      const who = `${d.persona.replace(/\s*\((human|agent)\)\s*$/i, "")}${d.engine ? ` (${d.engine})` : ""}`;
      ev.push({ key: `d${d.at}:${i}`, at: d.at, tone: d.buy ? "sale" : "pass", text: `${who} ${d.buy ? "bought" : "passed"}${v ? ` at ${fmtEur(v.price_cents)}` : ""}: “${d.reason.length > 70 ? d.reason.slice(0, 69) + "…" : d.reason}”` });
    });
    for (const r of reports) ev.push({ key: `g${r.generation}`, at: "", tone: "gen", text: `Generation ${r.generation} judged: ${r.killed.length} dropped, ${r.cloned.length} bred${r.error != null ? `, model error ${r.error.toFixed(2)}` : ""}` });
    return ev.sort((a, b) => b.at.localeCompare(a.at)).slice(0, 24);
  }, [decisions, reports, byId]);

  const item = (e: Ev, dup: string) => (
    <span key={dup + e.key} className="mr-10 inline-flex items-center gap-2 whitespace-nowrap text-sm">
      <span className={`h-1.5 w-1.5 rounded-full ${e.tone === "sale" ? "bg-sale shadow-[0_0_8px_var(--sale)]" : e.tone === "gen" ? "bg-accent" : "bg-ink-3"}`} />
      <span className={e.tone === "sale" ? "text-ink" : "text-ink-2"}>{e.text}</span>
    </span>
  );
  return (
    <div className="relative z-10 flex items-center gap-5 border-y border-hairline bg-card/60 px-10 py-2">
      <div className="flex shrink-0 items-baseline gap-2">
        <span className={`eq ${running ? "text-sale" : "text-ink-3"}`} aria-hidden><span /><span /><span /><span /></span>
        <Punch value={revenue} className="text-xl font-semibold tabular-nums">€{(shown ?? 0).toFixed(2)}</Punch>
        <span className="text-xs text-ink-3">test-mode revenue · {mine.length} orders</span>
      </div>
      {streak >= 2 && <span key={streak} className="combo shrink-0 rounded-full bg-sale px-3 py-0.5 text-sm font-bold text-[#04210c] shadow-[0_0_18px_var(--sale)]">{streak} test-mode orders in a row</span>}
      <div className="min-w-0 flex-1 overflow-hidden [mask-image:linear-gradient(90deg,transparent,#000_4%,#000_96%,transparent)]">
        {events.length ? (
          <div className="marquee" style={{ ["--marquee-s" as string]: `${Math.max(30, events.length * 7)}s` }}>
            {events.map((e) => item(e, "a"))}
            {events.map((e) => item(e, "b"))}
          </div>
        ) : (
          <span className="text-sm text-ink-3">Recent events appear here: every buyer visit, sale and generation.</span>
        )}
      </div>
    </div>
  );
}
