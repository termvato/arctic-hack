"use client";
import type { GenerationReport } from "@/contracts";
import type { Kind } from "./Label";
import { useCountUp } from "./useCountUp";
import { headline, type Backtest } from "./useBacktest";

function Stat({ i, eyebrow, value, fmt, kind, note, tone }: { i: number; eyebrow: string; value: number | null; fmt: (v: number) => string; kind: Kind; note?: React.ReactNode; tone?: "good" | "bad" }) {
  const shown = useCountUp(value);
  return (
    <div className="rise flex min-w-0 flex-col gap-2" style={{ ["--i" as string]: i }}>
      <div className="eyebrow">
        {eyebrow}
        <span className="ml-2 font-medium normal-case tracking-normal text-[#c7c7cc]">{kind}</span>
      </div>
      <div className="display">{shown == null ? <span className="text-ink-3">–</span> : fmt(shown)}</div>
      <div className={`min-h-5 truncate text-sm ${tone === "good" ? "text-sale" : tone === "bad" ? "text-death" : "text-ink-2"}`}>{note}</div>
    </div>
  );
}

/** Four numbers an investor reads in two seconds: the model is learning, money is real, buyers convert, and it holds on real history. */
export function HeroStats({ reports, errorFrom, engines, sales, revenueCents, visits, buys, backtest }: { reports: GenerationReport[]; errorFrom?: string | null; engines?: string; sales: number; revenueCents: number; visits: number; buys: number; backtest: Backtest | null }) {
  // Only generations that real buyers actually saw; the error is pooled calibration: |predicted − real sales| / views.
  const errs = [...reports].sort((a, b) => a.generation - b.generation).filter((r) => r.error != null && r.rows.some((x) => x.real_views > 0));
  const lastRows = errs.at(-1)?.rows ?? [];
  const predicted = lastRows.reduce((a, x) => a + x.predicted_p_buy * x.real_views, 0);
  const got = lastRows.reduce((a, x) => a + x.real_sales, 0);
  const first = errs[0]?.error ?? null;
  const last = errs.at(-1)?.error ?? null;
  const drop = first != null && last != null && errs.length > 1 && first > 0 ? (first - last) / first : null;
  const bt = headline(backtest);
  const rho = bt.model?.spearman?.est ?? null;
  const priceRho = bt.price?.spearman?.est ?? null;
  return (
    <div className="grid grid-cols-2 gap-x-10 gap-y-6 lg:grid-cols-4">
      <Stat
        i={0}
        eyebrow="Model error"
        value={last}
        fmt={(v) => v.toFixed(3)}
        kind="measured"
        tone={drop != null && drop > 0 ? "good" : undefined}
        note={
          (lastRows.length ? `predicted ${predicted.toFixed(1)} sales, got ${got}` : "sim vs real, per generation") +
          (drop != null ? ` · ${drop > 0 ? "↓" : "↑"}${Math.abs(drop * 100).toFixed(0)}% since gen ${errs[0].generation}` : "") +
          (errorFrom ? ` · ${errorFrom.length > 24 ? errorFrom.slice(0, 23) + "…" : errorFrom}` : "")
        }
      />
      <Stat i={1} eyebrow="Real sales" value={sales} fmt={(v) => Math.round(v).toString()} kind="measured" note={`€${(revenueCents / 100).toFixed(0)} through CREEM test checkout`} />
      <Stat i={2} eyebrow="Agent buy rate" value={visits ? buys / visits : null} fmt={(v) => `${(v * 100).toFixed(0)}%`} kind="measured" note={visits ? `${buys} of ${visits} agent buyers bought${engines ? ` · ${engines}` : ""}` : "send buyers to measure"} />
      <Stat
        i={3}
        eyebrow={`Backtest · ${backtest?.n ?? 19} real launches`}
        value={rho}
        fmt={(v) => `ρ ${v.toFixed(2)}`}
        kind="measured"
        note={priceRho != null ? `vs ${priceRho.toFixed(2)} for price alone · ${bt.leaks ?? 0} leaked pages` : "rank vs real outcomes"}
      />
    </div>
  );
}
