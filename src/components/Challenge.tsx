"use client";
// "Can you beat it?": one product, the five prices the store charged it at (REES46, sameItem.ts). The judge picks one
// price and keeps it. Primordial runs its full loop live, computed in the browser round by round (challengeLoop.ts):
// PREDICT with the market twin, ALLOCATE 100 visitors by Thompson sampling, MEASURE buys at the recorded rates,
// CORRECT the twin and drop losing prices. A new random seed every run, so two runs differ.
import { motion, useReducedMotion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { ChallengeFan } from "./ChallengeFan";
import { converged, effectiveCurves, newSeed, N_CURVES, perVisit, playRound, ROUND_SIZE, ROUNDS, startRun, twinBelief, twinError, type Run } from "./challengeLoop";
import { SAME_ITEM } from "./sameItem";

const ITEMS = SAME_ITEM.items.filter((it) => it.id !== "1307310");
const DEFAULT_ID = "1005157";
const YOU = "#ff9f0a";

type Phase = "idle" | "predict" | "allocate" | "measure" | "correct" | "done";
const STEPS = [{ key: "predict", label: "Predict" }, { key: "allocate", label: "Allocate" }, { key: "measure", label: "Measure" }, { key: "correct", label: "Correct" }] as const;
const DUR: Record<Exclude<Phase, "idle" | "done">, number> = { predict: 150, allocate: 380, measure: 270, correct: 250 }; // ms per round at 1x, about 1 s
const INTRO = 2400; // the first Predict: the twin's belief before any visit

const usd = (v: number) => `$${Math.round(v).toLocaleString("en-US")}`;
const usd2 = (v: number) => `$${v.toFixed(2)}`;
const title = (s: string) => (s.length <= 2 ? s.toUpperCase() : s.charAt(0).toUpperCase() + s.slice(1));
const pct = (x: number) => `${(100 * x).toFixed(x < 0.1 ? 1 : 0)}%`;

function Led({ state }: { state: "off" | "wait" | "run" | "done" }) { return <span data-led={state} className={`led led-${state} shrink-0`} />; }

/** Dollars that tick up to `v` (an exponential ease, stable at any frame rate); reduced motion jumps. */
function Money({ v, still }: { v: number; still: boolean }) {
  const [shown, setShown] = useState(v);
  const cur = useRef(v);
  useEffect(() => {
    let raf = 0, last = performance.now();
    const tick = (now: number) => {
      const a = still ? 1 : 1 - Math.exp(-(now - last) / 120);
      last = now;
      cur.current += (v - cur.current) * a;
      if (Math.abs(v - cur.current) < 0.5) cur.current = v;
      setShown(cur.current);
      if (cur.current !== v) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [v, still]);
  return <>{usd(shown)}</>;
}

export function Challenge() {
  const [itemId, setItemId] = useState(DEFAULT_ID);
  const [seed, setSeed] = useState(newSeed);
  const [run, setRun] = useState<Run | null>(null);
  const [phase, setPhase] = useState<Phase>("idle");
  const [playing, setPlaying] = useState(true);
  const [stepping, setStepping] = useState(false);
  const [speed, setSpeed] = useState<1 | 3>(1);
  const still = useReducedMotion() ?? false;
  const item = ITEMS.find((it) => it.id === itemId) ?? ITEMS[0];
  const levels = item.levels;
  const preview = startRun(levels, 0, seed); // the twin before any pick; the React Compiler memoizes it
  const view = run ?? preview;

  // The loop: one timer per phase. Each round is computed when its Allocate step starts, never before.
  useEffect(() => {
    if (!run || phase === "idle" || phase === "done" || (!playing && !stepping)) return;
    const ms = (phase === "predict" && run.rounds.length === 0 ? INTRO : DUR[phase]) / speed;
    const id = setTimeout(() => {
      if (phase === "predict") { setRun(playRound(run)); setPhase("allocate"); }
      else if (phase === "allocate") setPhase("measure");
      else if (phase === "measure") setPhase("correct");
      else if (run.rounds.length >= ROUNDS) { setPhase("done"); setStepping(false); }
      else { setPhase("predict"); setStepping(false); }
    }, ms);
    return () => clearTimeout(id);
  }, [run, phase, playing, stepping, speed]);

  const begin = (pick: number, s: number) => { setRun(startRun(levels, pick, s)); setPhase("predict"); setPlaying(true); setStepping(false); };
  const choose = (i: number) => { if (run && phase !== "done") return; if (run) { const s = newSeed(); setSeed(s); begin(i, s); } else begin(i, seed); };
  const again = () => { const s = newSeed(); setSeed(s); begin(view.pick, s); };
  const product = (id: string) => { setItemId(id); setSeed(newSeed()); setRun(null); setPhase("idle"); };

  const r = view.rounds.length, last = view.snaps[r], prev = view.snaps[Math.max(0, r - 1)];
  const mid = phase === "allocate" || phase === "measure"; // a round is on screen but the twin has not been corrected yet
  const fanSnap = mid ? prev : last;
  const money = phase === "allocate" ? prev : last;
  const round = r > 0 && phase !== "idle" ? view.rounds[r - 1] : null;
  const measured = phase !== "allocate";
  const belief = twinBelief(view.twin, fanSnap.w);
  const rpv = levels.map((l, i) => l.price * belief.mean[i]);
  const twinBest = rpv.indexOf(Math.max(...rpv));
  const pick = run ? run.pick : null, done = phase === "done";
  const q = (mid ? prev : last).q, dropped = (mid ? prev : last).dropped;
  const prices = levels.map((l) => l.price);
  const ess = Math.round(effectiveCurves(fanSnap.w));
  const stepIdx = STEPS.findIndex((s) => s.key === phase);
  const ledOf = (i: number) => (done ? "done" : phase === "idle" ? (i === 0 ? "run" : "off") : i === stepIdx ? "run" : i < stepIdx ? "done" : "wait");
  const youMore = Math.round(last.you - last.prim); // whole dollars, as shown

  const status = (() => {
    if (phase === "idle") return <>Predict: before any visit, the market twin expects <b>{usd2(prices[twinBest])}</b> to earn the most ({usd2(rpv[twinBest])} per visitor). Tap your price.</>;
    if (phase === "predict" && r === 0) return <>Predict: before any visit, the twin expects <b>{usd2(prices[twinBest])}</b> to earn the most ({usd2(rpv[twinBest])} per visitor).</>;
    if (phase === "predict") return <>Predict: the corrected twin now expects <b>{usd2(prices[twinBest])}</b> to earn the most ({usd2(rpv[twinBest])} per visitor).</>;
    if (!round) return null;
    if (phase === "allocate") return <>Allocate: {ROUND_SIZE} visitors split by each price&apos;s chance of being best. The twin expects {round.predicted.toFixed(1)} of them to buy.</>;
    if (phase === "measure") return <>Measure: <b className="text-sale">{round.actual} of {ROUND_SIZE} bought</b> at the recorded buy rates.</>;
    const gap = round.actual - round.predicted;
    const drop = round.droppedNow.length ? <> · Improve: dropped {round.droppedNow.map((i) => usd2(prices[i])).join(", ")}, under 1% chance of being best.</> : null;
    return <>Correct: predicted {round.predicted.toFixed(1)} buys, {round.actual} happened (gap {gap >= 0 ? "+" : ""}{gap.toFixed(1)}). Curves reweighted.{drop}</>;
  })();

  const visitors = round?.visitors ?? [];
  const slots = new Array<number>(levels.length).fill(0);
  const dots = visitors.map((v, j) => ({ ...v, j, s: slots[v.lane]++ }));
  const roundRev = round ? round.buys.map((b, i) => b * prices[i]) : null;

  const lines = [
    { key: "prim", label: "Primordial", v: money.prim, color: "var(--accent)" },
    { key: "you", label: pick === null ? "Your price" : `Your price (${usd2(prices[pick])})`, v: money.you, color: YOU },
    { key: "best", label: done ? `Best recorded price (${usd2(prices[view.bestIdx])})` : "Best recorded price (revealed at the end)", v: money.best, color: "var(--ink-3)" },
  ];
  const maxRev = Math.max(1, ...lines.map((l) => l.v));
  const conv = run && done ? converged(run) : 0;

  return (
    <div className="mx-auto w-full max-w-[1500px]">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        {ITEMS.map((it) => (
          <button key={it.id} type="button" onClick={() => product(it.id)} className={`rounded-full border px-4 py-1.5 text-sm ${it.id === item.id ? "border-ink bg-ink text-ground" : "border-hairline text-ink-2 hover:border-[#3a3a40]"}`}>
            {title(it.brand)} {it.kind}
          </button>
        ))}
      </div>
      <div className="mb-3 flex flex-wrap items-baseline gap-x-4 gap-y-1">
        <div className="text-3xl font-semibold tracking-tight">{title(item.brand)} {item.kind}</div>
        <div className="text-lg text-ink-2">{pick === null ? "The store sold it at these five prices. Which one earns the most per visitor? Tap it, then watch Primordial learn." : "Your price stays fixed. Primordial predicts, allocates, measures and corrects, round by round."}</div>
      </div>

      <div className="mb-3 flex flex-wrap items-center gap-x-5 gap-y-2 rounded-2xl border border-hairline px-4 py-2.5">
        <div className="flex items-center gap-3">
          {STEPS.map((s, i) => (
            <span key={s.key} className={`flex items-center gap-1.5 text-[15px] ${ledOf(i) === "run" ? "font-semibold text-ink" : "text-ink-2"}`}>
              {i > 0 && <span className="mr-1.5 text-ink-3">›</span>}
              <Led key={ledOf(i)} state={ledOf(i)} />{s.label}
            </span>
          ))}
          <span className="text-ink-3">↻</span>
        </div>
        <div className="text-[15px] tabular-nums text-ink-2">{run ? <>Round <b className="text-ink">{Math.max(1, r)}</b> of {ROUNDS} · {(r * ROUND_SIZE).toLocaleString("en-US")} of {(ROUNDS * ROUND_SIZE).toLocaleString("en-US")} visitors</> : "Waiting for your price"}</div>
        <div className="ml-auto flex items-center gap-2 text-sm">
          <button type="button" disabled={!run || done} onClick={() => { setPlaying(!playing); setStepping(false); }} className="rounded-full border border-hairline px-4 py-1.5 text-ink-2 hover:text-ink disabled:opacity-40">{playing ? "Pause" : "Play"}</button>
          <button type="button" disabled={!run || done} onClick={() => { setPlaying(false); setStepping(true); }} className="rounded-full border border-hairline px-4 py-1.5 text-ink-2 hover:text-ink disabled:opacity-40">Step one round</button>
          <span className="flex overflow-hidden rounded-full border border-hairline">
            {([1, 3] as const).map((s) => <button key={s} type="button" onClick={() => setSpeed(s)} className={`px-3 py-1.5 tabular-nums ${speed === s ? "bg-ink text-ground" : "text-ink-2 hover:text-ink"}`}>{s}×</button>)}
          </span>
        </div>
      </div>
      <div className="mb-3 min-h-[28px] text-lg text-ink-2" aria-live="polite">{status}</div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1.3fr_1fr]">
        <div>
          <div data-tour="challenge" className="grid grid-cols-5 gap-3">
            {levels.map((l, i) => {
              const mine = pick === i, off = dropped[i] > 0, justNow = phase === "correct" && !!round?.droppedNow.includes(i);
              const best = done && i === view.bestIdx;
              return (
                <button key={`${l.price}-${off}`} type="button" disabled={!!run && !done} onClick={() => choose(i)}
                  className={`rounded-2xl border px-2 py-3 text-center transition-colors ${justNow && !still ? "shake-out" : ""} ${mine ? "border-[#ff9f0a] bg-[#ff9f0a14]" : best ? "border-sale" : "border-hairline"} ${off ? "opacity-40 grayscale" : ""} ${!run || done ? "hover:border-ink-2" : ""}`}>
                  <div className={`text-2xl font-semibold tabular-nums xl:text-[28px] ${mine ? "text-[#ff9f0a]" : best ? "text-sale" : ""}`}>{usd2(l.price)}</div>
                  <div className="mt-1 text-sm tabular-nums text-ink-2">twin: {usd2(rpv[i])}/visitor</div>
                  <div className="mt-0.5 h-5 text-sm tabular-nums">
                    {off ? <span className="text-ink-3">dropped</span> : run ? <span className={`whitespace-nowrap ${q[i] >= 0.5 ? "text-accent" : "text-ink-3"}`}>{pct(q[i])} chance best</span> : null}
                  </div>
                  <div className="mt-1 flex h-5 flex-wrap justify-center gap-1 text-xs">
                    {mine && <span className="rounded-full bg-[#ff9f0a] px-2 font-semibold text-black">your price</span>}
                    {i === twinBest && !off && <span className="rounded-full border border-ink-3 px-2 text-ink">twin&apos;s pick</span>}
                    {best && <span className="rounded-full bg-sale px-2 font-semibold text-black">recorded best</span>}
                  </div>
                </button>
              );
            })}
          </div>
          <div className="relative mt-2">
            {done && run ? (
              <div className="row-in mt-2 flex min-h-[200px] flex-col justify-center rounded-2xl border border-hairline bg-[#141416] px-6 py-4">
                <div className="text-2xl font-semibold tracking-tight">
                  {youMore < 0 ? <>Primordial earned <span className="text-accent">{usd(-youMore)}</span> more than your price this run.</> : youMore > 0 ? <>Your price earned <span className="text-[#ff9f0a]">{usd(youMore)}</span> more than Primordial this run.</> : <>A tie this run.</>}
                </div>
                <div className="mt-2 space-y-1 text-[17px] text-ink-2">
                  <div>Primordial ended on <b className="text-ink">{usd2(prices[conv])}</b>; the recorded best price is <b className="text-sale">{usd2(prices[run.bestIdx])}</b>{conv === run.bestIdx ? " (the same)" : ""}.</div>
                  <div>It spent <b className="text-ink">{(ROUNDS * ROUND_SIZE - last.n[run.bestIdx]).toLocaleString("en-US")}</b> of {(ROUNDS * ROUND_SIZE).toLocaleString("en-US")} visitors on other prices while learning.</div>
                  <div>Twin&apos;s error against the recorded buy rates: <b className="text-ink">{(100 * twinError(run, run.snaps[0])).toFixed(1)}</b> points at the start, <b className="text-ink">{(100 * twinError(run, last)).toFixed(1)}</b> at the end (average over the five prices).</div>
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <button type="button" onClick={again} className="press rounded-full bg-ink px-5 py-2 font-semibold text-ground">Run again</button>
                  <span className="text-sm text-ink-3">or tap another price above, or pick another product:</span>
                  <select value={item.id} onChange={(e) => product(e.target.value)} className="rounded-full border border-hairline bg-transparent px-3 py-1.5 text-sm text-ink-2">
                    {ITEMS.map((it) => <option key={it.id} value={it.id} className="bg-[#141416]">{title(it.brand)} {it.kind}</option>)}
                  </select>
                </div>
              </div>
            ) : (
            <svg viewBox="0 0 1000 240" className="w-full overflow-visible" role="img" aria-label="This round's visitors by price; green bought">
              {levels.map((l, i) => <rect key={l.price} x={i * 200 + 8} y={44} width={184} height={192} rx={16} fill="#ffffff05" stroke={pick === i ? "#ff9f0a66" : "var(--hairline)"} opacity={dropped[i] ? 0.4 : 1} />)}
              <rect x={410} y={2} width={180} height={30} rx={15} fill="#141416" stroke="var(--hairline)" />
              <text x={500} y={23} textAnchor="middle" fontSize="16" fill="var(--ink-2)">{run ? `${ROUND_SIZE} visitors · round ${Math.max(1, r)}` : `${ROUND_SIZE} visitors a round`}</text>
              {dots.map((d) => {
                const cx = d.lane * 200 + 100 - 77 + (d.s % 12) * 14, cy = 60 + Math.floor(d.s / 12) * 14;
                const fill = !measured ? "#a1a1a6" : d.buy ? "#30d158" : "#3a3a40";
                const rr = measured && d.buy ? 6.5 : 5;
                const style = { transition: still ? undefined : "fill 250ms ease, r 250ms ease", filter: measured && d.buy ? "drop-shadow(0 0 6px #30d158)" : undefined };
                return still
                  ? <circle key={`${r}-${d.j}`} cx={cx} cy={cy} r={rr} fill={fill} style={style} />
                  : <motion.circle key={`${r}-${d.j}`} initial={{ cx: 500, cy: 17, opacity: 0 }} animate={{ cx, cy, opacity: 1 }} transition={{ duration: 0.3 / speed, delay: (d.j / ROUND_SIZE) * (0.22 / speed), ease: "easeOut" }} r={rr} fill={fill} style={style} />;
              })}
              {round && levels.map((l, i) => (
                <g key={l.price}>
                  <text x={i * 200 + 100} y={208} textAnchor="middle" fontSize="22" fontWeight={600} fill={round.visits[i] ? "var(--ink)" : "var(--ink-3)"} className="tabular-nums">{round.visits[i]} visitors</text>
                  <text x={i * 200 + 100} y={232} textAnchor="middle" fontSize="18" fill={measured && round.buys[i] ? "var(--sale)" : "var(--ink-3)"}>{measured ? (round.buys[i] ? `${round.buys[i]} bought · +${usd(roundRev![i])}` : "0 bought") : "…"}</text>
                </g>
              ))}
              {!run && <text x={500} y={140} textAnchor="middle" fontSize="20" fill="var(--ink-3)">Visitors stream into the price lanes once you pick a price.</text>}
            </svg>
            )}
          </div>
          <div className="mt-1 grid grid-cols-5 gap-3 text-center text-sm tabular-nums text-ink-3">
            {levels.map((l, i) => (
              <div key={l.price}>
                <span className="text-ink-2">{money.n[i].toLocaleString("en-US")}</span> visitors, <span className={money.k[i] ? "text-sale" : ""}>{money.k[i]}</span> bought
                {done && <div className="text-ink-2">recorded {pct(l.k / l.n)} · {usd2(perVisit(l))}/visitor</div>}
              </div>
            ))}
          </div>
        </div>

        <div className="flex flex-col">
          <div className="text-lg"><span className="font-semibold">Market twin</span> <span className="text-ink-2">· {N_CURVES} candidate demand curves</span></div>
          <div className="mb-1 text-sm text-ink-3">Faint lines: candidate curves, buy rate against price; bad predictors fade{run && r > 0 ? ` (weight now on about ${ess})` : ""}. White: their average. Green: buy rates measured so far.</div>
          <ChallengeFan twin={view.twin} w={fanSnap.w} prices={prices} n={fanSnap.n} k={fanSnap.k} pick={pick} dropped={dropped} still={still} />
          <div className="mt-2 space-y-2">
            {lines.map((l) => (
              <div key={l.key}>
                <div className="flex items-baseline justify-between text-[15px]">
                  <span style={{ color: l.color }} className={l.key === "prim" ? "font-semibold" : ""}>{l.label}</span>
                  <span className={`tabular-nums ${l.key === "prim" ? "text-2xl font-semibold" : "text-xl"}`} style={{ color: l.key === "best" ? "var(--ink-2)" : l.color }}><Money v={l.v} still={still} /></span>
                </div>
                <div className="mt-1 h-2.5 overflow-hidden rounded-full bg-[#ffffff0a]">
                  <div className="h-full rounded-full" style={{ width: `${(100 * l.v) / maxRev}%`, background: l.color, transition: still ? undefined : "width 400ms ease" }} />
                </div>
              </div>
            ))}
            <div className="text-xs text-ink-3">Revenue from {(r * ROUND_SIZE).toLocaleString("en-US")} simulated visitors each, at the recorded buy rates.</div>
          </div>
        </div>
      </div>
      <div className="mt-3 text-xs text-ink-3">Recorded prices and purchase rates from one store (REES46, 2019). Prices ran on different days; visitors here are simulated at those recorded rates.</div>
    </div>
  );
}
