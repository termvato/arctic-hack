"use client";
// Results sheet: a prediction report for the selected idea. Prediction first (verdict, outcome), then the evidence
// (price, who buys, crowd vs pilot, learning), then the dissent (refusals in the agents' words, what could make it
// wrong). Every number comes from report.ts; the track record of the method sits at the end, collapsed.
import { useEffect, useMemo, useState } from "react";
import type { AgentDecision } from "@/buyers/agent";
import type { AppState } from "@/contracts";
import { BacktestPanel } from "./BacktestPanel";
import { fmtEur, Label } from "./Label";
import type { SimRun } from "./market";
import { RaceChart } from "./RaceChart";
import { MEASURED } from "./raceData";
import { buildReport, crowdLine, pct, reportText, type Rate, type Report as R } from "./report";
import type { Backtest } from "./useBacktest";

/** The latest simulated-crowd run stored for this idea (GET /api/sim), unless the dashboard holds a fresher one. */
function useStoredSim(treeId: string | undefined, fresh: SimRun | undefined) {
  const [stored, setStored] = useState<SimRun | null>(null);
  useEffect(() => {
    if (!treeId || fresh) return;
    let alive = true;
    fetch(`/api/sim?tree_id=${encodeURIComponent(treeId)}`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((j: SimRun | null) => { if (alive) setStored(j && j.tree_id === treeId ? j : null); })
      .catch(() => {});
    return () => { alive = false; };
  }, [treeId, fresh]);
  return fresh ?? (stored?.tree_id === treeId ? stored : null);
}

/** Slot for human-market evidence from web research (sentiment and quotes). Renders `<HarshTruth treeId>` once
 * src/components/HarshTruth.tsx exists on main; until then it renders nothing. */
export function HumanEvidenceSlot({ treeId }: { treeId: string }) {
  void treeId;
  return null;
}

export function Report({ state, treeId, decisions, sim, backtest }: { state: AppState | null; treeId: string | undefined; decisions: AgentDecision[]; sim?: SimRun; backtest: Backtest | null }) {
  const run = useStoredSim(treeId, sim);
  const r = useMemo(() => buildReport({ state, treeId, decisions, sim: run }), [state, treeId, decisions, run]);
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    if (!r) return;
    try {
      await navigator.clipboard.writeText(reportText(r));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {}
  };
  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-10 text-lg">
      {!r ? (
        <div className="py-10 text-center text-2xl text-ink-3">Plant an idea to get its prediction report.</div>
      ) : (
        <>
          <Verdict r={r} onCopy={copy} copied={copied} />
          <Outcome r={r} treeId={treeId!} />
          <Price r={r} />
          <WhoBuys r={r} />
          <Crowd r={r} />
          <Learned r={r} />
          <Wrong r={r} />
        </>
      )}
      <Method backtest={backtest} />
    </div>
  );
}

function Section({ n, title, pending, children }: { n: number; title: string; pending?: boolean; children?: React.ReactNode }) {
  return (
    <section className="border-t border-hairline pt-6">
      <h3 className="mb-4 flex items-baseline gap-3 text-2xl font-semibold tracking-tight">
        <span className="tabular-nums text-ink-3">{n}</span>
        {title}
      </h3>
      {pending ? <div className="text-ink-3">After the first pilot.</div> : children}
    </section>
  );
}

/** Provenance tag at a readable size next to a big number. */
const Big = ({ kind }: { kind: "measured" | "modelled" | "set" }) => <span className="text-2xl"><Label kind={kind} /></span>;
const ci = (x: Rate) => <span className="text-ink-3"> [{Math.round(x.lo * 100)}-{Math.round(x.hi * 100)}%]</span>;
const per = (cents: number) => `€${(cents / 100).toFixed(2)}`;
const Th = ({ children, right }: { children?: React.ReactNode; right?: boolean }) => <th className={`py-2 font-medium text-ink-3 ${right ? "text-right" : ""}`}>{children}</th>;

function Verdict({ r, onCopy, copied }: { r: R; onCopy: () => void; copied: boolean }) {
  const v = r.verdict;
  return (
    <section className="flex flex-wrap items-start justify-between gap-6">
      <div className="min-w-0 flex-1">
        <div className="text-base text-ink-2">Idea · generation {r.generation}</div>
        <div className="mt-1 text-3xl font-semibold tracking-tight">{r.idea}</div>
        {v ? (
          <div className="mt-6 flex flex-wrap items-end gap-x-12 gap-y-4">
            <div className="min-w-0">
              <div className="text-sm font-medium uppercase tracking-wider text-ink-3">{v.source === "twin" ? "1 · market twin's pick, before any visit" : v.clear ? "1 · launch this" : "1 · no clear winner yet"}</div>
              <div className="mt-1 text-2xl font-semibold">{v.title}</div>
              <div className="text-6xl font-semibold tabular-nums tracking-tight">{fmtEur(v.price_cents)}<Big kind="set" /></div>
            </div>
            <div>
              <div className={`text-6xl font-semibold tabular-nums tracking-tight ${v.clear ? "text-sale" : ""}`}>{pct(v.sure)}<Big kind="modelled" /></div>
              <div className="text-base text-ink-3">{v.source === "pilot" ? "of draws ahead · from agent-buyer visits" : "of the twin's demand curves rank it first · not yet tested"}</div>
            </div>
          </div>
        ) : (
          <div className="mt-6 text-2xl text-ink-3">No version to launch yet.</div>
        )}
      </div>
      <button type="button" onClick={onCopy} className="press shrink-0 rounded-full border border-hairline px-5 py-2 text-base font-medium hover:border-[#3a3a40]">{copied ? "Copied" : "Copy as text"}</button>
    </section>
  );
}

function Outcome({ r, treeId }: { r: R; treeId: string }) {
  const a = r.agent;
  return (
    <Section n={2} title="Predicted launch outcome">
      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        <div className="rounded-2xl border border-hairline p-6">
          <div className="text-base font-medium text-ink-2">{a ? "Agent market: measured" : "Agent market: market twin prediction (measured after the first pilot)"}</div>
          {a ? (
            <>
              <div className="mt-2 text-5xl font-semibold tabular-nums tracking-tight">{pct(a.rate.rate)}<Big kind="measured" /></div>
              <div className="text-ink-2">buy rate{ci(a.rate)} · {a.orders} test-mode orders from {a.visits} visits</div>
              <div className="mt-2 text-ink-2"><span className="font-semibold text-ink">{per(a.perVisit)}</span> per agent visit</div>
              {a.lead && <div className="mt-2 text-base text-ink-3">leading version: {a.lead.k}/{a.lead.n} bought, {pct(a.lead.rate)}{ci(a.lead)}{a.leadPerVisit != null && <> · {per(a.leadPerVisit)} per visit</>}</div>}
            </>
          ) : r.twin ? (
            <>
              <div className="mt-2 text-5xl font-semibold tabular-nums tracking-tight">{pct(r.twin.p)}<Big kind="modelled" /></div>
              <div className="text-ink-2">predicted buy rate · {per(r.twin.perVisit)} per agent visit</div>
            </>
          ) : <div className="mt-2 text-ink-3">No prediction yet.</div>}
        </div>
        <div className="rounded-2xl border border-hairline p-6">
          <div className="text-base font-medium text-ink-2">Human market: modelled</div>
          <div className="mt-2 text-5xl font-semibold tabular-nums tracking-tight">{r.human.per1000}<span className="text-2xl text-ink-2"> in 1,000</span><Big kind="modelled" /></div>
          <div className="text-ink-2">visitors would buy</div>
          <div className="mt-2 text-base text-ink-3">{r.human.fromPilot ? "Level from 1.6M recorded REES46 shop sessions; ranking from agent buyers (untested for people)." : "Recorded shop conversion (REES46). This idea's position is known after the first pilot."}</div>
        </div>
      </div>
      <HumanEvidenceSlot treeId={treeId} />
    </Section>
  );
}

function Price({ r }: { r: R }) {
  const { points, best, peakNotFound } = r.price;
  const top = Math.max(1, ...points.map((p) => p.perVisit));
  return (
    <Section n={3} title="Price" pending={!r.hasPilot}>
      <div className="mb-3 text-xl">
        {peakNotFound ? <span className="font-semibold">Peak not found: test higher prices.</span> : best && <>Best price found: <span className="font-semibold">{fmtEur(best.price_cents)}</span>{points.length === 1 && <span className="text-ink-3"> (the only price tested)</span>}</>}
      </div>
      <table className="w-full text-left tabular-nums">
        <thead><tr><Th>Price</Th><Th>Visits (n)</Th><Th>Buy rate<Label kind="measured" /></Th><Th>Revenue per visit</Th></tr></thead>
        <tbody>
          {points.map((p) => (
            <tr key={p.price_cents} className="border-t border-hairline">
              <td className={`py-2 ${p === best ? "font-semibold" : ""}`}>{fmtEur(p.price_cents)}</td>
              <td>{p.visits.n}{p.versions > 1 && <span className="text-ink-3"> · {p.versions} versions</span>}</td>
              <td>{p.visits.k}/{p.visits.n} {pct(p.visits.rate)}{ci(p.visits)}</td>
              <td><span className="flex items-center gap-3"><span className="w-16">{per(p.perVisit)}</span><span className="h-2 rounded-full bg-sale" style={{ width: `${(p.perVisit / top) * 200}px`, opacity: p === best ? 1 : 0.45 }} /></span></td>
            </tr>
          ))}
        </tbody>
      </table>
    </Section>
  );
}

function RateTable({ head, rows }: { head: string; rows: { key: string; label: string; sub?: string; rate: Rate }[] }) {
  return (
    <table className="w-full text-left tabular-nums">
      <thead><tr><Th>{head}</Th><Th right>Decided to buy</Th></tr></thead>
      <tbody>
        {rows.map((x) => (
          <tr key={x.key} className="border-t border-hairline">
            <td className="py-2">{x.label}{x.sub && <span className="text-ink-3"> · {x.sub}</span>}</td>
            <td className="text-right">{x.rate.n ? <>{x.rate.k}/{x.rate.n} {pct(x.rate.rate)}{ci(x.rate)}</> : <span className="text-ink-3">no visits</span>}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function WhoBuys({ r }: { r: R }) {
  return (
    <Section n={4} title="Who buys and who refuses" pending={!r.hasPilot}>
      {!r.decisions ? (
        <div className="text-ink-3">No agent-buyer decisions logged for this idea.</div>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-8 md:grid-cols-2">
            <RateTable head="Buyer type" rows={r.buyerTypes.map((b) => ({ key: b.key, label: b.label, sub: b.kind ?? undefined, rate: b.rate }))} />
            <div>
              <RateTable head="Model" rows={r.models.rows} />
              {r.models.unlogged > 0 && <div className="mt-1 text-base text-ink-3">{r.models.unlogged} early decisions without a logged model are not in this table.</div>}
            </div>
          </div>
          {r.refusals.length > 0 && (
            <div className="mt-6">
              <div className="mb-2 text-base font-medium text-ink-2">Why they refuse, in their own words</div>
              <ol className="flex flex-col gap-3">
                {r.refusals.map((x) => (
                  <li key={x.reason} className="grid grid-cols-[14rem_minmax(0,1fr)] gap-4 border-t border-hairline pt-3">
                    <span><span className="font-semibold">{x.reason}</span><br /><span className="text-base text-ink-3">{x.count} refusals · {pct(x.share)}</span></span>
                    <span><span className="italic text-ink-2">“{x.quote.text}”</span><br /><span className="text-base text-ink-3">{x.quote.persona} · {x.quote.engine}</span></span>
                  </li>
                ))}
              </ol>
            </div>
          )}
        </>
      )}
    </Section>
  );
}

function Crowd({ r }: { r: R }) {
  const c = r.crowd;
  return (
    <Section n={5} title="Simulated crowd vs pilot" pending={!r.hasPilot}>
      {!c ? (
        <div className="text-ink-3">The simulated crowd has not been run on this idea yet. Its buys are a simulation and never count as sales.</div>
      ) : (
        <>
          <div className={`mb-3 text-xl ${c.agree === false ? "font-semibold" : ""}`}>{crowdLine(c)}</div>
          <table className="w-full text-left tabular-nums">
            <thead><tr><Th>Version (generation {c.generation})</Th><Th>{c.personas}-persona crowd<Label kind="modelled" /></Th><Th>Agent buyers<Label kind="measured" /></Th></tr></thead>
            <tbody>
              {c.rows.map((x) => (
                <tr key={x.v.id} className="border-t border-hairline">
                  <td className="max-w-[28rem] truncate py-2" title={x.v.title}>{x.v.title} <span className="text-ink-3">{fmtEur(x.v.price_cents)}</span></td>
                  <td>{x.crowd.buys}/{x.crowd.views} {pct(x.crowd.rate)}</td>
                  <td className={x.disagree ? "font-semibold" : ""}>{x.pilot ? <>{x.pilot.k}/{x.pilot.n} {pct(x.pilot.rate)}{ci(x.pilot)}{x.disagree && " · disagree"}</> : <span className="text-ink-3">no visits</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </Section>
  );
}

function Learned({ r }: { r: R }) {
  const l = r.learn, c = l.calibration;
  return (
    <Section n={6} title="How much the model learned" pending={!l.gens.length}>
      <div className="mb-3 text-xl">{c.predicted.toFixed(1)} predicted → <span className="font-semibold">{c.actual} actual</span> sales over {c.views} visits: {l.text}</div>
      <table className="w-full text-left tabular-nums">
        <thead><tr><Th>Generation</Th><Th right>New visits</Th><Th right>Predicted<Label kind="modelled" /></Th><Th right>Actual<Label kind="measured" /></Th><Th right>Gap (standard errors)</Th></tr></thead>
        <tbody>
          {l.gens.map((g) => (
            <tr key={g.generation} className="border-t border-hairline">
              <td className="py-2">Gen {g.generation}</td><td className="text-right">{g.visits}</td><td className="text-right">{g.predicted.toFixed(1)}</td><td className="text-right">{g.actual}</td>
              <td className={`text-right ${g.gapSe != null && Math.abs(g.gapSe) >= 2 ? "font-semibold" : "text-ink-2"}`}>{g.gapSe == null ? "–" : `${g.gapSe >= 0 ? "+" : "−"}${Math.abs(g.gapSe).toFixed(1)}`}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {(l.before != null || l.after != null) && (
        <div className="mt-4 text-ink-2">
          Twin&apos;s belief for the leading version: <span className="text-ink">{l.before != null ? pct(l.before) : "–"}</span> before any visit → <span className="font-semibold text-ink">{l.after != null ? pct(l.after) : "–"}</span> now
          {l.observed && <> · agent buyers {l.observed.k}/{l.observed.n} {pct(l.observed.rate)}{ci(l.observed)}</>} · {l.curves.alive} of {l.curves.total} demand curves alive
        </div>
      )}
    </Section>
  );
}

function Wrong({ r }: { r: R }) {
  return (
    <Section n={7} title="What could make this wrong" pending={!r.hasPilot}>
      <ul className="flex flex-col gap-2">
        {r.risks.map((x) => <li key={x} className="border-t border-hairline pt-2 text-ink-2 first:border-t-0 first:pt-0">{x}</li>)}
      </ul>
    </Section>
  );
}

/** The method's track record on recorded data and real launches. Not about the selected idea. */
function Method({ backtest }: { backtest: Backtest | null }) {
  return (
    <details className="group border-t border-hairline pt-6">
      <summary className="flex cursor-pointer list-none items-baseline gap-3 text-2xl font-semibold tracking-tight">
        <span className="tabular-nums text-ink-3">8</span>
        How we know the method works
        <span className="text-base font-normal text-ink-3">· track record on other data, not about this idea · <span className="group-open:hidden">show</span><span className="hidden group-open:inline">hide</span></span>
      </summary>
      <div className="mt-6 text-base">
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
        <div className="mb-2 text-sm font-medium tracking-wide text-ink-2">Blind backtest on real launches (Keenable Time Machine, no hindsight) · measured</div>
        <div className="mb-8 rounded-2xl border border-hairline p-5">{backtest?.methods?.length ? <BacktestPanel data={backtest} /> : <div className="text-ink-3">Backtest data not loaded.</div>}</div>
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
    </details>
  );
}
