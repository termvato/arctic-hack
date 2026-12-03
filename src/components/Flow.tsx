"use client";
// "How it works", live: the loop Primordial runs, drawn as a flowchart. Which step glows is read from the app's real
// state (planting, the simulated crowd call, a buyers round, the generation call, autopilot). Every number on a step
// is a value from state. When nothing is running the loop only idles; it never fakes activity.
import { useReducedMotion } from "motion/react";
import { fmtEur } from "./Label";

export type FlowData = {
  idea: string | null;
  planting: boolean;
  simBusy: boolean;
  buyersRunning: boolean;
  inFlight: number;
  genBusy: boolean;
  auto: { round: number; step: string } | null;
  done: boolean; // autopilot finished on this idea
  autoRule: { sure: number; maxRounds: number };
  generation: number | null;
  versions: number; // versions written for the current generation
  twinsAlive: number;
  twinsDropped: number;
  live: number;
  round: { visits: number; buys: number };
  shopped: boolean; // the current shelf has agent-buyer visits
  report: { generation: number; predicted: number; actual: number; killed: number; bred: number } | null;
  sim: { personas: number; views: number; buys: number; seconds: number } | null;
  winner: { title: string; price_cents: number; sure: number } | null;
};

type Key = "idea" | "mutate" | "twin" | "crowd" | "pilot" | "buyers" | "measure" | "correct" | "select" | "launch";
type Led = "off" | "wait" | "run" | "done";
type Step = { key: Key; n: string; title: string; value: string; line: string; active: boolean; done: boolean };

/** Which steps are running right now, from real state only. Planting does steps 1 to 4 in one server call, so they light together. */
export function flowSteps(d: FlowData): Step[] {
  const has = d.idea != null;
  const measuring = !!d.auto && !d.buyersRunning && !d.genBusy && d.shopped;
  const r = d.report;
  return [
    { key: "idea", n: "1", title: "Idea", value: d.planting ? "reading…" : has ? "planted" : "waiting", line: d.idea ?? "Type one sentence, or paste a product link.", active: d.planting, done: has && !d.planting },
    { key: "mutate", n: "2", title: "Mutate", value: has ? `${d.versions} versions` : "–", line: "The idea is rewritten as different products, audiences and prices.", active: d.planting, done: has && !d.planting && d.versions > 0 },
    { key: "twin", n: "3", title: "Market twin", value: has ? `${d.twinsAlive} demand curves` : "–", line: "The forward model: each curve is one guess at how buyers react to price.", active: d.planting, done: has && !d.planting && d.twinsAlive > 0 },
    { key: "crowd", n: "3b", title: "Simulated crowd", value: d.simBusy ? "shopping…" : d.sim ? `${d.sim.buys} of ${d.sim.views} views bought` : "not run this generation", line: d.sim ? `${d.sim.personas} simulated shoppers on Verda, ${d.sim.seconds} s. Simulation only, never counted as sales.` : "Simulated shoppers on Verda try the same shelf. Simulation only, never counted as sales.", active: d.simBusy, done: !!d.sim && !d.simBusy },
    { key: "pilot", n: "4", title: "Pilot", value: has ? `${d.live} on sale` : "–", line: "Hardware-in-the-loop: the picked versions go on real CREEM checkout pages, test mode.", active: d.planting, done: has && !d.planting && d.live > 0 },
    { key: "buyers", n: "5", title: "Agent buyers", value: d.buyersRunning ? `${d.inFlight} decided so far` : d.round.visits ? `${d.round.buys} of ${d.round.visits} bought` : "not sent yet", line: "Agents on Claude, DeepSeek, Kimi and GLM buy or pass. Agent market: measured.", active: d.buyersRunning, done: d.shopped && !d.buyersRunning },
    { key: "measure", n: "6", title: "Measure", value: r ? `${r.predicted.toFixed(1)} predicted · ${r.actual} sold` : "no generation judged yet", line: r ? `Generation ${r.generation}: the twin's forecast against test-mode orders. The gap is its error.` : "The twin's forecast is compared with test-mode orders. The gap is its error.", active: measuring, done: d.shopped && !d.buyersRunning && !measuring },
    { key: "correct", n: "7", title: "Correct the twin", value: has ? `${d.twinsDropped} curves dropped` : "–", line: "System identification: curves that predicted the orders wrong are dropped.", active: d.genBusy, done: false },
    { key: "select", n: "8", title: "Select", value: r ? `${r.killed} killed · ${r.bred} bred` : "–", line: r ? `Generation ${r.generation}: losing versions are killed, winners breed the next one.` : "Losing versions are killed. Winners breed the next generation.", active: d.genBusy, done: false },
    { key: "launch", n: "✓", title: "Launch this", value: d.winner ? `${fmtEur(d.winner.price_cents)} · ahead ${Math.round(d.winner.sure * 100)}%` : "no leader yet", line: d.winner ? `${d.winner.title}. Ahead in that share of draws among piloted versions.` : `Autopilot stops when one version is ahead in ${Math.round(d.autoRule.sure * 100)}% of draws, or after ${d.autoRule.maxRounds} rounds.`, active: d.done, done: d.done },
  ];
}

export function flowStatus(d: FlowData): string {
  if (d.planting) return "Planting: reading the idea, writing versions, asking the twin, launching the pilot";
  if (d.idea == null) return "Waiting for an idea";
  if (d.genBusy) return "Correcting the twin and selecting the next generation";
  if (d.buyersRunning && d.simBusy) return "Agent buyers and the simulated crowd are shopping";
  if (d.buyersRunning) return "Agent buyers are shopping";
  if (d.simBusy) return "The simulated crowd is shopping";
  if (d.auto) return `Autopilot · round ${d.auto.round} · measuring`;
  if (d.done) return "Autopilot finished: one version to launch";
  return "Paused. Press Run on autopilot to start the loop.";
}

// Layout in a 1200 x 600 box. Top row runs left to right, bottom row right to left: the loop is 2 → 3 → 4 → 5 → 6 → 7 → 8 → 2.
const POS: Record<Key, [number, number]> = { idea: [120, 90], mutate: [360, 90], twin: [600, 90], crowd: [840, 90], pilot: [1080, 90], buyers: [1080, 490], measure: [840, 490], correct: [600, 490], select: [360, 490], launch: [840, 290] };
const NW = 208, NH = 144;
type Edge = { from: Key; to: Key; label?: string; dashed?: boolean };
const EDGES: Edge[] = [
  { from: "idea", to: "mutate" }, { from: "mutate", to: "twin" }, { from: "twin", to: "crowd" }, { from: "crowd", to: "pilot" },
  { from: "pilot", to: "buyers", label: "test checkout" }, { from: "buyers", to: "measure" }, { from: "measure", to: "correct" }, { from: "correct", to: "select" },
  { from: "select", to: "mutate", label: "next generation" }, { from: "correct", to: "twin", label: "corrected twin", dashed: true }, { from: "measure", to: "launch", label: "one version ahead" },
];
function ends(e: Edge): [number, number, number, number] {
  const [ax, ay] = POS[e.from], [bx, by] = POS[e.to];
  if (ay === by) { const s = Math.sign(bx - ax); return [ax + (s * NW) / 2, ay, bx - (s * NW) / 2 - s * 8, by]; }
  const s = Math.sign(by - ay);
  return [ax, ay + (s * NH) / 2, bx, by - (s * NH) / 2 - s * 8];
}
/** A status light, like on a rack: dark = nothing to do, dim amber = waiting, bright pulsing = running now, green = done for this lap. */
function led(s: Step, has: boolean): Led { return s.active ? "run" : s.done ? "done" : has ? "wait" : "off"; }
function Light({ state, small }: { state: Led; small?: boolean }) {
  return <span data-led={state} className={`led led-${state} shrink-0 ${small ? "led-sm" : ""}`} />;
}
/** A light pulse along a path: a bright head with a fading tail. */
function Pulse({ path, dur, begin = 0, gap, r = 4, dim = false }: { path: string; dur: number; begin?: number; gap: number; r?: number; dim?: boolean }) {
  return (
    <>
      {[4, 3, 2, 1, 0].map((i) => (
        <circle key={i} r={i === 0 ? r : r * (1 - i * 0.14)} fill={i === 0 ? "#f2f8ff" : "var(--accent)"} opacity={(dim ? 0.55 : 1) * (i === 0 ? 1 : 0.55 - i * 0.11)} style={i === 0 ? { filter: "drop-shadow(0 0 5px #9fd0ff) drop-shadow(0 0 12px var(--accent))" } : undefined}>
          <animateMotion dur={`${dur}s`} begin={`${begin + i * gap}s`} repeatCount="indefinite" path={path} />
        </circle>
      ))}
    </>
  );
}
const LOOP = "M 360 90 L 1080 90 L 1080 490 L 360 490 Z";

export function Flow({ d }: { d: FlowData }) {
  const steps = flowSteps(d);
  const by = new Map(steps.map((s) => [s.key, s]));
  const still = useReducedMotion();
  const anyActive = steps.some((s) => s.active);
  const has = d.idea != null;
  return (
    <div className={`mx-auto max-w-[1280px] ${anyActive ? "" : "flow-idle"}`}>
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-3">
        <div className="text-lg text-ink-2">The market twin is our world model: 200 candidate demand curves corrected by every order.</div>
        <div className="flex items-center gap-2 text-sm">
          <Light state={anyActive ? "run" : has ? "wait" : "off"} />
          <span data-flow-status className={anyActive ? "text-ink" : "text-ink-2"}>{flowStatus(d)}</span>
        </div>
      </div>
      <div className="relative w-full" style={{ aspectRatio: "1200 / 600" }}>
        <svg viewBox="0 0 1200 600" className="absolute inset-0 h-full w-full" aria-hidden>
          <defs>
            <marker id="flow-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M 0 0 L 10 5 L 0 10 z" fill="#4a4a52" /></marker>
            <marker id="flow-arrow-on" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M 0 0 L 10 5 L 0 10 z" fill="#c9cdd6" /></marker>
          </defs>
          {EDGES.map((e) => {
            const [x1, y1, x2, y2] = ends(e);
            const on = by.get(e.to)!.active && (e.to !== "launch" || d.done);
            const path = `M ${x1} ${y1} L ${x2} ${y2}`;
            const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
            const len = Math.abs(x2 - x1) + Math.abs(y2 - y1), dur = Math.max(0.5, len / 260);
            return (
              <g key={`${e.from}-${e.to}`}>
                <path d={path} fill="none" stroke={on ? "#8b8f99" : "#3a3a40"} strokeWidth={on ? 2 : 1.5} strokeDasharray={e.dashed ? "4 6" : undefined} markerEnd={`url(#flow-arrow${on ? "-on" : ""})`} />
                {e.label && <text x={x1 === x2 ? mx + 10 : mx} y={x1 === x2 ? my + 4 : my - 8} fill={on ? "var(--ink)" : "var(--ink-3)"} fontSize="12.5" textAnchor={x1 === x2 ? "start" : "middle"}>{e.label}</text>}
                {on && !still && [0, dur / 2].map((b) => <Pulse key={b} path={path} dur={dur} begin={b} gap={dur * 0.035} />)}
              </g>
            );
          })}
          {/* A test-mode order just landed during the buyers step: one flash from Agent buyers into Measure. */}
          {d.buyersRunning && d.round.buys > 0 && !still && (() => {
            const [x1, y1, x2, y2] = ends({ from: "buyers", to: "measure" });
            return <path key={d.round.buys} d={`M ${x1} ${y1} L ${x2} ${y2}`} className="flow-sale" fill="none" stroke="#d6ffe1" strokeWidth="5" strokeLinecap="round" />;
          })()}
          {/* Idle: one slow light around the loop. It marks the route, not activity. */}
          {!anyActive && !still && <Pulse path={LOOP} dur={16} gap={0.11} r={3.5} dim />}
        </svg>
        {steps.map((s) => {
          const [cx, cy] = POS[s.key];
          const opt = s.key === "crowd", state = led(s, has);
          const saleHit = s.key === "measure" && d.buyersRunning && d.round.buys > 0 && !still;
          return (
            <div key={s.key} style={{ left: `${((cx - NW / 2) / 1200) * 100}%`, top: `${((cy - NH / 2) / 600) * 100}%`, width: `${(NW / 1200) * 100}%`, height: `${(NH / 600) * 100}%` }}
              className={`absolute flex flex-col overflow-hidden rounded-2xl border bg-[#141416] px-3.5 py-2.5 transition-colors duration-500 ${s.active ? "flow-on border-accent" : "border-hairline"} ${opt && !s.active ? "border-dashed" : ""}`}>
              <div className="flex items-center gap-2">
                <span className={`grid h-5 min-w-5 place-items-center rounded-full px-1 text-[11px] font-semibold ${s.active ? "bg-accent text-black" : "bg-[#ffffff12] text-ink-2"}`}>{s.n}</span>
                <span className="truncate text-[15px] font-semibold">{s.title}</span>
                <span className="relative ml-auto flex">
                  <Light key={state} state={state} />
                  {saleHit && <span key={d.round.buys} className="led-ping" />}
                </span>
              </div>
              <div key={s.value} className={`mt-1 truncate text-[17px] font-semibold tabular-nums ${s.active ? "text-ink" : "text-ink-2"} ${still ? "" : "row-in"}`}>{s.value}</div>
              <div className="mt-0.5 line-clamp-3 text-xs leading-snug text-ink-3">{s.line}</div>
            </div>
          );
        })}
        <div className="absolute flex flex-col justify-center" style={{ left: "1.5%", top: "33%", width: "25%", height: "34%" }}>
          <div className="text-sm text-ink-3">Lap</div>
          <div className="text-6xl font-semibold tabular-nums tracking-tight">{d.generation == null ? "–" : <span key={d.generation} className={still ? "" : "punch"}>{d.generation}</span>}</div>
          <div className="text-sm text-ink-2">{d.generation == null ? "no idea planted yet" : `generation ${d.generation} of this idea is on the rig`}</div>
          {d.auto && <div className="mt-1 text-sm text-ink-3">autopilot round {d.auto.round} of up to {d.autoRule.maxRounds}</div>}
        </div>
      </div>
      <div className="mt-4 grid grid-cols-1 gap-x-8 gap-y-1 text-sm text-ink-3 md:grid-cols-2">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <span className="flex items-center gap-1.5"><Light state="run" small /> running now</span>
          <span className="flex items-center gap-1.5"><Light state="done" small /> done for the versions on sale</span>
          <span className="flex items-center gap-1.5"><Light state="wait" small /> waiting</span>
        </div>
        <div>Steps 1 to 4 happen in one go when an idea is planted, so they light up together.</div>
        <div>Agent buyers are AI models, not people. Their orders are CREEM test-mode orders. The human market is modelled from recorded shop data.</div>
        <div>The simulated crowd is a second opinion shown beside the twin. Its buys never count as sales.</div>
      </div>
    </div>
  );
}

/** The same loop as one line of chips under the ticker, each with its status light. Click to open the full chart. */
export function FlowStrip({ d, onOpen }: { d: FlowData; onOpen: () => void }) {
  const all = flowSteps(d), has = d.idea != null;
  const steps = all.filter((s) => s.key !== "launch");
  const exit = all.at(-1)!;
  const idle = !all.some((s) => s.active);
  return (
    <button type="button" onClick={onOpen} title="How it works: open the live flowchart" className={`relative z-10 flex w-full items-center gap-1.5 overflow-hidden px-10 py-1.5 text-left text-[13px] ${idle ? "flow-idle" : ""}`}>
      {steps.map((s, i) => (
        <span key={s.key} className="flex shrink-0 items-center gap-1.5">
          {i > 0 && <span className={s.active ? "text-ink" : "text-ink-3"}>›</span>}
          <span className={`flex min-w-0 items-center gap-1.5 rounded-full border px-2.5 py-0.5 transition-colors duration-500 ${s.active ? "flow-on border-accent text-ink" : "border-hairline text-ink-2"}`}>
            <Light key={led(s, has)} state={led(s, has)} small />
            <span className="shrink-0 whitespace-nowrap">{s.title}</span>
            {s.active && s.key !== "idea" && <span className="truncate tabular-nums text-ink-2">· {s.value}</span>}
          </span>
        </span>
      ))}
      <span className="text-ink-3">↻</span>
      <span className={`ml-1 flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-0.5 ${exit.active ? "flow-on border-accent text-ink" : "border-hairline text-ink-2"}`}><Light key={led(exit, has)} state={led(exit, has)} small />{exit.active ? "Launch this" : `lap ${d.generation ?? "–"}`}</span>
      <span className="ml-auto shrink-0 text-ink-3">How it works ↗</span>
    </button>
  );
}
