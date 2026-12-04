"use client";
// Guided demo (docs/pitch/TOUR.md): a spotlight tour the founder drives while pitching. It points at the app and reads its
// state; while it plays, the dashboard replays a recorded run of one idea (replay.ts). Edit the words in STEPS.
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { AppState } from "@/contracts";
import type { FlowData } from "./Flow";
import { pickReplayTree, replayClock, replaySpans, replaySpeed, type Replay } from "./replay";
import { META, RACE } from "./raceData";
import { SPRING } from "./springs";

export type TourSheet = "forest" | "results" | "challenge";
export type Side = "right" | "left" | "below" | "above";
export type TourStep = {
  id: string;
  /** The pitch chapter shown on the card. */
  chapter?: "PREDICT" | "IMPROVE" | "CORRECT";
  /** CSS selector of what to light up; every match gets its own cut-out. null = a full-screen card. */
  target: string | null;
  /** The sheet the target lives in; the tour opens it on this step. */
  sheet?: TourSheet;
  /** Where the card should sit if it fits there. */
  prefer?: Side;
  headline: string; // the caption, at most 8 words
  tech?: string; // one short technical line
  /** Shown while ready() is false. */
  waiting?: string;
  ready?: (d: FlowData) => boolean;
  /** Seconds on screen in the auto run (default 10). */
  seconds?: number;
  /** Not in the auto run; reachable by number keys and arrows. */
  extra?: boolean;
  /** In the auto run, wait up to this many extra seconds for ready(). */
  hold?: number;
  /** Show the idea's text being typed into the target's input (visual only, never submitted). */
  typing?: boolean;
};

const usd = (v: number) => `$${Math.round(v).toLocaleString("en-US")}`;
const t = (id: string) => `[data-tour="${id}"]`;

/** The one-minute walkthrough, in pitch order, then the extra stops. Edit the words here. */
/** Typed into the idea box on the first 20-second stop when no idea is selected (a picture only). */
export const TOUR_EXAMPLE_IDEA = "calibration data for the SO-101 robot arm";

export const STEPS: TourStep[] = [
  { id: "open", target: null, seconds: 6, headline: "No founder should launch on gut." },
  { id: "predict", chapter: "PREDICT", target: `${t("idea")}, ${t("twin")}`, headline: "Type an idea; the market twin predicts sales", tech: "200 candidate demand curves: a particle filter over buyers", waiting: "waiting for an idea to be planted…", ready: (d) => d.idea != null && !d.planting && d.twinsAlive > 0 },
  { id: "human", chapter: "PREDICT", target: t("harsh"), headline: "Human buyers: modelled, not yet measured", tech: "Web research and synthetic humans set the prior" },
  { id: "improve", chapter: "IMPROVE", target: t("evolution"), headline: "Versions mutate; losers die, winners breed", tech: "24 versions per generation; Thompson sampling picks who gets traffic", waiting: "waiting for the versions to be written…", ready: (d) => d.versions > 0 && !d.planting },
  { id: "correct", chapter: "CORRECT", target: `${t("measure")}, ${t("buyers")}`, headline: "Agent buyers pay; test-mode orders correct predictions", tech: "Every checkout reweights the curves", waiting: "waiting for the first test-mode orders…", hold: 8, ready: (d) => d.round.buys > 0 },
  { id: "outcome", target: t("launch"), headline: "Predicted launch outcome", tech: "Agent market measured, human market modelled", waiting: "waiting for a leading version…", ready: (d) => d.winner != null },
  { id: "close", target: null, seconds: 4, headline: "Predict. Improve. Correct." },
  { id: "proof", extra: true, target: t("proof"), sheet: "results", headline: `${usd(RACE.thompson_pooled_sharp.at(-1)!)} against ${usd(RACE.ab.at(-1)!)} from the same ${META.visits.toLocaleString("en-US")} visits`, tech: "Our launch rule vs a tuned A/B test, recorded shop data" },
  { id: "challenge", extra: true, target: t("challenge"), sheet: "challenge", prefer: "above", headline: "Your turn: can you beat it?", tech: "Pick a price; we race it on the same visits" },
];

/** The default 20-second version (`/?demo=1`, the button): 4 stops of 5 s, then the overlay fades out by itself. */
export const QUICK_STEPS: TourStep[] = [
  { id: "q-idea", target: t("idea"), seconds: 5, typing: true, headline: "You type an idea." },
  { id: "q-predict", target: t("twin"), seconds: 5, headline: "It predicts every version." },
  { id: "q-correct", target: t("buyers"), seconds: 5, headline: "Real checkouts correct it." },
  { id: "q-launch", target: t("launch"), seconds: 5, headline: "It tells you what to launch." },
];

export const secondsOf = (s: TourStep) => s.seconds ?? 10;
/** A tour: its steps; `last` is the end card it stops on, or steps.length when it fades out by itself. */
export type Route = { steps: TourStep[]; last: number; seconds: number };
const route = (steps: TourStep[], endCard: boolean): Route => {
  const auto = steps.filter((x) => !x.extra);
  const last = endCard ? steps.map((x) => !x.extra).lastIndexOf(true) : auto.length;
  return { steps, last, seconds: auto.reduce((a, x) => a + secondsOf(x), 0) };
};
export const LONG = route(STEPS, true);
export const QUICK = route(QUICK_STEPS, false);
/** `/?demo=60` is the one-minute version; anything else the 20-second one. */
export const routeFor = (demo: string | null) => (demo === "60" ? LONG : QUICK);
/** The auto run stops on its last stop (the end card). */
export const RUN_LAST = LONG.last;
export const runStart = (i: number, r: Route = LONG) => r.steps.slice(0, i).filter((x) => !x.extra).reduce((a, x) => a + secondsOf(x), 0);
export const RUN_SECONDS = LONG.seconds;

/** The step counter: "3 of 6" in the auto run, none on the end card, just the number on the extra stops. */
export function counter(i: number, r: Route = LONG): string | null {
  if (r.steps[i]?.extra) return `${i + 1}`;
  return i < r.last ? `${i + 1} of ${r.last}` : null;
}

/** Auto run: move on after the step's seconds, or, on a hold step that is not ready yet, when it is (at most `hold` s later). */
export function autoNext(s: TourStep, ms: number, ready: boolean): boolean {
  const due = secondsOf(s) * 1000;
  return ms >= due && (ready || !s.hold || ms >= due + s.hold * 1000);
}

export type TourReplay = { state: AppState | null; treeId: string | undefined; decisions?: Replay["decisions"]; onReplay: (r: Replay | null) => void };

export type TourAction = number | "exit" | "auto";
/** Keys: Right, Space or Page Down next; Left or Page Up back; 1 to 9 jump (0 is step 10); Home first, End last; A auto; Esc exit. */
export function tourKey(key: string, i: number, n: number): TourAction | null {
  if (key === "ArrowRight" || key === " " || key === "PageDown") return Math.min(n - 1, i + 1);
  if (key === "ArrowLeft" || key === "PageUp") return Math.max(0, i - 1);
  if (key === "Home") return 0;
  if (key === "End") return n - 1;
  if (key === "Escape") return "exit";
  if (key === "a" || key === "A") return "auto";
  if (/^[0-9]$/.test(key)) { const j = key === "0" ? 9 : Number(key) - 1; return j < n ? j : null; }
  return null;
}

export type StepStatus = "static" | "waiting" | "ready";
export function stepStatus(s: TourStep, d: FlowData | null): StepStatus {
  if (!s.ready) return "static";
  return d && s.ready(d) ? "ready" : "waiting";
}

export type Rect = { x: number; y: number; w: number; h: number };
export type Size = { w: number; h: number };
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const M = 20, GAP = 28;

/** Where the caption card goes: beside the lit area (union of the holes) on the first side it fits, never over it if any side fits. */
export function placeCard(holes: Rect[], card: Size, view: Size, prefer?: Side): { x: number; y: number; side: Side | "center" } {
  const center = { x: (view.w - card.w) / 2, y: (view.h - card.h) / 2, side: "center" as const };
  if (!holes.length) return center;
  const x0 = Math.max(0, Math.min(...holes.map((h) => h.x))), y0 = Math.max(0, Math.min(...holes.map((h) => h.y)));
  const x1 = Math.min(view.w, Math.max(...holes.map((h) => h.x + h.w))), y1 = Math.min(view.h, Math.max(...holes.map((h) => h.y + h.h)));
  if (x1 <= x0 || y1 <= y0) return center;
  const room: Record<Side, number> = { right: view.w - M - x1 - GAP, left: x0 - GAP - M, below: view.h - M - y1 - GAP, above: y0 - GAP - M };
  const need: Record<Side, number> = { right: card.w, left: card.w, below: card.h, above: card.h };
  const order = [...new Set<Side>([...(prefer ? [prefer] : []), "right", "left", "below", "above"])];
  const beside = (r: Rect, s: Side) => {
    const cx = r.x + r.w / 2 - card.w / 2, cy = r.y + r.h / 2 - card.h / 2;
    const p = { right: [r.x + r.w + GAP, cy], left: [r.x - GAP - card.w, cy], below: [cx, r.y + r.h + GAP], above: [cx, r.y - GAP - card.h] }[s];
    return { x: clamp(p[0], M, Math.max(M, view.w - M - card.w)), y: clamp(p[1], M, Math.max(M, view.h - M - card.h)), side: s };
  };
  const all = { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  const side = order.find((s) => room[s] >= need[s]);
  if (side) return beside(all, side);
  // No side of the whole lit area has room: sit beside one lit thing without touching any of them.
  const clear = (p: { x: number; y: number }) => !holes.some((h) => p.x < h.x + h.w && h.x < p.x + card.w && p.y < h.y + h.h && h.y < p.y + card.h);
  for (const h of holes) for (const s of order) { const p = beside(h, s); if (clear(p)) return p; }
  return beside(all, order.reduce((a, b) => (room[b] / need[b] > room[a] / need[a] ? b : a)));
}

/** Card width: a narrow card beside the lit area, a wide short one above or below it, narrow again between several lit things. */
export function cardWidth(holes: Rect[], view: Size): number {
  if (!holes.length) return Math.min(1100, view.w - 160);
  const narrow = clamp(view.w * 0.32, 440, 640);
  const x0 = Math.min(...holes.map((h) => h.x)), x1 = Math.max(...holes.map((h) => h.x + h.w));
  const y0 = Math.min(...holes.map((h) => h.y)), y1 = Math.max(...holes.map((h) => h.y + h.h));
  const side = Math.max(view.w - M - x1 - GAP, x0 - GAP - M);
  if (side >= 400) return Math.min(narrow, Math.floor(side));
  const stack = Math.max(view.h - M - y1 - GAP, y0 - GAP - M);
  return holes.length > 1 && stack < 180 ? narrow : Math.min(1040, view.w - 2 * M);
}

/** How far to scroll so the lit area is on screen, leaving room for the card on its preferred side. */
export function scrollDelta(r: Rect, view: Size, prefer?: Side): number {
  const top = 80, bottom = view.h - M;
  if (prefer === "below") return r.y - top;
  if (prefer === "above") return r.y + r.h - bottom;
  if (r.y >= top && r.y + r.h <= bottom) return 0;
  return r.h <= bottom - top ? r.y + r.h / 2 - (top + bottom) / 2 : r.y - top;
}

const scroller = (el: HTMLElement) => {
  for (let p = el.parentElement; p; p = p.parentElement) {
    const o = getComputedStyle(p).overflowY;
    if ((o === "auto" || o === "scroll") && p.scrollHeight > p.clientHeight) return p;
    if (getComputedStyle(p).position === "fixed") return null;
  }
  return window;
};

/** In a sticky bar (the header): scrolling does not move it. */
const pinned = (el: HTMLElement) => {
  for (let p: HTMLElement | null = el; p; p = p.parentElement) if (getComputedStyle(p).position === "sticky") return true;
  return false;
};

const PAD = 10, RX = 26;
type Geo = { holes: Rect[]; view: Size; card: Size };

/** The "Guided demo" header button plus the overlay. `?demo=1` in the URL starts it. */
export function Tour({ d, onSheet, replay }: { d: FlowData; onSheet: (s: TourSheet | null) => void; replay: TourReplay }) {
  const [i, setI] = useState<number | null>(null);
  const [auto, setAuto] = useState(false);
  const [r, setR] = useState<Route>(QUICK);
  const [leaving, setLeaving] = useState(false);
  const rr = useRef(r);
  const at = useRef<number | null>(null);
  const now = useRef({ d, replay });
  useEffect(() => { at.current = i; now.current = { d, replay }; rr.current = r; });

  // The recorded run of one idea, its clock mapped onto the auto run; the view snaps back on exit and at the end card.
  const [speed, setSpeed] = useState<string | null>(null);
  const play = useRef<(() => void) | null>(null);
  const started = useRef<number | null>(null); // tour start, while the replay waits for the first state
  const stopReplay = () => { started.current = null; play.current?.(); play.current = null; };
  const startReplay = (t0: number) => {
    const { state, treeId } = now.current.replay;
    if (!state) { started.current = t0; return; }
    // A running autopilot follows the selected idea; switching or cutting its view would steer the live run.
    if (now.current.d.auto) return;
    const tree = pickReplayTree(state, treeId);
    if (!tree) return;
    let alive = true;
    let timer: ReturnType<typeof setInterval> | undefined;
    play.current = () => { alive = false; clearInterval(timer); setSpeed(null); now.current.replay.onReplay(null); };
    // On a fresh page load the selected idea's decisions may not have arrived yet: fetch them rather than replay an empty run.
    const known = tree === treeId && now.current.replay.decisions?.length ? Promise.resolve({ decisions: now.current.replay.decisions }) : null;
    void (known ?? fetch(`/api/buyers?tree_id=${encodeURIComponent(tree)}`, { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : {}))
      .catch(() => ({})))
      .then((j: { decisions?: Replay["decisions"] }) => {
        if (!alive) return;
        const decisions = j.decisions ?? [];
        const spans = replaySpans(state, tree, decisions);
        if (!spans.length || spans.at(-1)!.end <= spans[0].start) return;
        const total = runStart(rr.current.last, rr.current) * 1000;
        setSpeed(replaySpeed(spans, total / 1000));
        const tick = () => now.current.replay.onReplay({ tree, t: replayClock(spans, (performance.now() - t0) / total), decisions });
        tick();
        timer = setInterval(tick, 150);
      });
  };
  useEffect(() => stopReplay, []);
  useEffect(() => {
    if (started.current != null && replay.state) { const t0 = started.current; started.current = null; startReplay(t0); }
  });

  const go = (n: number | null, start?: Route) => {
    if (start && at.current == null) { rr.current = start; setR(start); }
    const steps = rr.current.steps;
    const prev = at.current == null ? undefined : steps[at.current];
    const next = n == null ? undefined : steps[n];
    setLeaving(false);
    if (next?.sheet) onSheet(next.sheet);
    else if (next || prev?.sheet) onSheet(null);
    if (n == null) setAuto(false);
    else if (at.current == null) {
      setAuto(true);
      (document.activeElement as HTMLElement | null)?.blur?.();
      stopReplay();
      startReplay(performance.now());
    }
    if (n == null || n === rr.current.last) stopReplay();
    setI(n);
  };
  const goRef = useRef(go);
  useEffect(() => { goRef.current = go; });

  useEffect(() => {
    const demo = new URLSearchParams(window.location.search).get("demo");
    if (demo !== "1" && demo !== "60") return;
    const timer = setTimeout(() => goRef.current(0, routeFor(demo)), 0);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (i == null) return;
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName))) {
        if (e.key === "Escape") { el.blur(); e.preventDefault(); e.stopImmediatePropagation(); }
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const a = tourKey(e.key, i, rr.current.steps.length);
      if (a == null) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (a === "exit") goRef.current(null);
      else if (a === "auto") setAuto((x) => !x);
      else if (a !== i) goRef.current(a);
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [i]);

  useEffect(() => {
    const steps = r.steps;
    if (i == null || !auto || steps[i].extra || i >= r.last) return;
    const t0 = performance.now();
    const timer = setInterval(() => {
      if (!autoNext(steps[i], performance.now() - t0, stepStatus(steps[i], now.current.d) !== "waiting")) return;
      if (i + 1 < r.last) goRef.current(i + 1);
      else if (i + 1 < steps.length && !steps[i + 1].extra) goRef.current(i + 1);
      // No end card: fade the overlay out and leave the live dashboard.
      else { clearInterval(timer); setLeaving(true); setTimeout(() => goRef.current(null), 600); }
    }, 200);
    return () => clearInterval(timer);
  }, [i, auto, r]);

  return (
    <>
      <button type="button" onClick={() => go(0, QUICK)} title="Guided demo for the pitch (or add ?demo=1 to the URL)" className="rounded-full border border-hairline px-4 py-1.5 font-medium text-ink transition-colors hover:border-[#3a3a40]">Guided demo</button>
      {i != null && createPortal(<Overlay r={r} leaving={leaving} i={i} d={d} speed={speed} auto={auto} onAuto={() => setAuto((x) => !x)} onGo={go} />, document.body)}
    </>
  );
}

function Overlay({ r, leaving, i, d, speed, auto, onAuto, onGo }: { r: Route; leaving: boolean; i: number; d: FlowData; speed: string | null; auto: boolean; onAuto: () => void; onGo: (n: number | null) => void }) {
  const step = r.steps[i];
  const still = useReducedMotion();
  const card = useRef<HTMLDivElement>(null);
  const [geo, setGeo] = useState<Geo>({ holes: [], view: { w: 1440, h: 900 }, card: { w: 0, h: 0 } });

  // Follow the target every frame: the app keeps moving under the overlay (sheets rise, tiles grow, the page scrolls).
  useEffect(() => {
    let raf = 0, last = "", scrolled = false;
    const t0 = performance.now();
    const tick = () => {
      const els = step.target ? [...document.querySelectorAll<HTMLElement>(step.target)] : [];
      const holes = els.map((e) => e.getBoundingClientRect()).filter((r) => r.width > 0 && r.height > 0)
        .map((r) => ({ x: Math.round(r.left - PAD), y: Math.round(r.top - PAD), w: Math.round(r.width + 2 * PAD), h: Math.round(r.height + 2 * PAD) }));
      const view = { w: window.innerWidth, h: window.innerHeight };
      const c = { w: card.current?.offsetWidth ?? 0, h: card.current?.offsetHeight ?? 0 };
      if (!scrolled && els[0] && performance.now() - t0 > (step.sheet ? 350 : 0)) {
        scrolled = true;
        const rs = els.filter((e) => !pinned(e)).map((e) => e.getBoundingClientRect()).filter((r) => r.height > 0);
        const y0 = Math.min(...rs.map((r) => r.top)), y1 = Math.max(...rs.map((r) => r.bottom));
        const dy = rs.length ? Math.round(scrollDelta({ x: 0, y: y0, w: 0, h: y1 - y0 }, view, step.prefer)) : 0;
        if (dy) scroller(els[0])?.scrollBy({ top: dy, behavior: still ? "auto" : "smooth" });
      }
      const key = JSON.stringify([holes, view, c]);
      if (key !== last) { last = key; setGeo({ holes, view, card: c }); }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [step, still]);

  const status = stepStatus(step, d);
  // Lights up when the state arrives while this step is on screen.
  const [seen, setSeen] = useState(`${i}:${status}`);
  const [flashed, setFlashed] = useState({ i: -1, n: 0 });
  if (seen !== `${i}:${status}`) {
    if (seen === `${i}:waiting` && status === "ready") setFlashed((f) => ({ i, n: f.n + 1 }));
    setSeen(`${i}:${status}`);
  }

  const flash = flashed.i === i ? flashed.n : 0;
  const full = step.target == null;
  const cardW = cardWidth(geo.holes, geo.view);
  const pos = placeCard(geo.holes, { w: cardW, h: geo.card.h }, geo.view, step.prefer);
  const move = still ? { duration: 0 } : SPRING;
  const { w: vw, h: vh } = geo.view;
  const block = `M0 0H${vw}V${vh}H0Z ` + geo.holes.map((h) => `M${h.x} ${h.y}h${h.w}v${h.h}h${-h.w}Z`).join(" ");
  const wide = !full && cardW > 640;
  const small = "text-[clamp(16px,1.15vw,21px)]";
  const chapter = step.chapter && <span className="font-semibold tracking-[0.18em] text-accent">{step.chapter}</span>;
  const count = counter(i, r);
  const badge = count && <span className="grid h-[1.9em] min-w-[1.9em] place-items-center rounded-full bg-accent px-2 font-semibold text-black tabular-nums">{i + 1}</span>;
  const notes = (
    <AnimatePresence mode="wait" initial={false}>
      <motion.div key={step.id} initial={still ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={still ? undefined : { opacity: 0 }} transition={{ duration: 0.18 }}>
        {step.tech && <div className={`${wide ? "" : "mt-4"} leading-snug text-ink-2 ${full ? "text-[clamp(19px,1.4vw,26px)]" : "text-[clamp(19px,1.35vw,24px)]"}`}>{step.tech}</div>}
        {status === "waiting" && step.waiting && (
          <div className={`mt-2 flex items-center gap-2.5 ${small} text-[#ff9f0a]`}>
            <span className={`h-2.5 w-2.5 rounded-full bg-[#ff9f0a] ${still ? "" : "animate-pulse"}`} />{step.waiting}
          </div>
        )}
        {speed && (
          <div className={`mt-3 flex items-center gap-2.5 ${small} text-ink-3`}>
            <span className={`h-2.5 w-2.5 rounded-full bg-ink-3 ${still ? "" : "animate-pulse"}`} />recorded run · replayed at {speed}
          </div>
        )}
        {status === "ready" && flash > 0 && (
          <motion.div key={flash} className={`mt-2 flex items-center gap-2.5 ${small} font-medium text-sale`} initial={still ? false : { opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} transition={SPRING}>
            <span className="h-2.5 w-2.5 rounded-full bg-sale shadow-[0_0_10px_var(--sale)]" />here it is{speed ? "" : ", live"}
          </motion.div>
        )}
      </motion.div>
    </AnimatePresence>
  );
  const controls = (
    <div className={`flex items-center gap-4 ${wide ? "shrink-0" : "w-full"}`}>
      <div className="flex items-center gap-1.5">
        {r.steps.map((s, k) => (
          <button key={s.id} type="button" onClick={() => onGo(k)} aria-label={`Step ${k + 1}: ${s.headline}`} className="grid h-5 place-items-center px-0.5">
            <span className={`block h-2.5 rounded-full transition-all duration-300 ${s.extra ? "scale-75" : ""} ${k === i ? "w-6 bg-accent" : k < i ? "w-2.5 bg-ink-2" : "w-2.5 bg-[#ffffff26]"}`} />
          </button>
        ))}
      </div>
      <div className="ml-auto flex items-center gap-3 text-sm text-ink-3">
        <button type="button" onClick={onAuto} aria-pressed={auto} title={`Advance automatically, ${r.seconds} s in all (A)`} className={`relative overflow-hidden rounded-full border px-3 py-0.5 ${auto ? "border-accent text-ink" : "border-hairline hover:text-ink-2"}`}>
          auto
        </button>
        {!wide && <span className="hidden whitespace-nowrap xl:inline">← → · Esc</span>}
        <button type="button" onClick={() => onGo(null)} className="rounded-full border border-hairline px-3 py-0.5 hover:text-ink-2">exit</button>
      </div>
    </div>
  );
  const from = (runStart(i, r) / r.seconds) * 100, to = ((runStart(i, r) + secondsOf(step)) / r.seconds) * 100;
  const tone = status === "waiting" ? "#ff9f0a" : "var(--accent)";

  return (
    <motion.div className="fixed inset-0 z-[80]" style={{ pointerEvents: "none" }} data-tour-overlay={step.id} initial={false} animate={{ opacity: leaving ? 0 : 1 }} transition={{ duration: still ? 0 : 0.5 }}>
      {step.typing && step.target && <Typing target={step.target} text={d.idea ?? TOUR_EXAMPLE_IDEA} still={!!still} />}
      <svg className="absolute inset-0 h-full w-full" aria-hidden>
        <defs>
          <mask id="tour-mask">
            <rect width="100%" height="100%" fill="white" />
            <AnimatePresence>
              {geo.holes.map((h, k) => (
                <motion.rect key={k} rx={RX} fill="black" initial={{ x: h.x + h.w / 2, y: h.y + h.h / 2, width: 0, height: 0 }} animate={{ x: h.x, y: h.y, width: h.w, height: h.h }} exit={{ width: 0, height: 0, opacity: 0 }} transition={move} />
              ))}
            </AnimatePresence>
          </mask>
        </defs>
        <motion.rect width="100%" height="100%" fill="#050508" mask="url(#tour-mask)" initial={{ opacity: 0 }} animate={{ opacity: full ? 0.9 : 0.74 }} transition={still ? { duration: 0 } : { duration: 0.4 }} />
        {geo.holes.map((h, k) => (
          <motion.rect key={k} rx={RX} fill="none" initial={false} animate={{ x: h.x, y: h.y, width: h.w, height: h.h, stroke: tone }} transition={move} strokeWidth={2.5} style={{ filter: `drop-shadow(0 0 14px ${status === "waiting" ? "#ff9f0a" : "#2997ff"})` }} />
        ))}
        {flash > 0 && !still && geo.holes.map((h, k) => (
          <motion.rect key={`${flash}-${k}`} rx={RX} fill="none" stroke="var(--sale)" x={h.x} y={h.y} width={h.w} height={h.h} initial={{ opacity: 1, strokeWidth: 14 }} animate={{ opacity: 0, strokeWidth: 2 }} transition={{ duration: 1.8, ease: "easeOut" }} />
        ))}
        {/* Clicks outside the lit area do nothing; inside it the app works as usual (type the idea, pick a price). */}
        <path d={block} fillRule="evenodd" fill="transparent" style={{ pointerEvents: "all" }} />
      </svg>

      {!step.extra && (
        <div className="absolute inset-x-0 top-0 h-1 bg-[#ffffff14]">
          <motion.div key={`${i}-${auto}`} className="h-full bg-accent" initial={{ width: `${from}%` }} animate={{ width: `${auto ? to : from}%` }} transition={{ duration: auto ? secondsOf(step) : 0, ease: "linear" }} />
        </div>
      )}
      <motion.div
        ref={card}
        role="dialog"
        aria-label={`Guided demo${count ? `, step ${count}` : ""}: ${step.headline}`}
        onMouseDown={(e) => e.preventDefault()}
        className={`absolute left-0 top-0 rounded-3xl border border-hairline bg-[#121215]/95 text-ink shadow-[0_24px_80px_rgba(0,0,0,0.6)] ${full ? "px-16 py-14" : wide ? "px-8 py-5" : "px-8 py-7"}`}
        style={{ width: cardW, pointerEvents: "auto", opacity: geo.card.h ? undefined : 0 }}
        initial={false}
        animate={{ x: pos.x, y: pos.y }}
        transition={move}
      >
        <AnimatePresence mode="wait" initial={false}>
          <motion.div key={step.id} initial={still ? false : { opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={still ? undefined : { opacity: 0, y: -6 }} transition={{ duration: 0.18 }}>
            {!wide && (
              <div className="mb-3 flex items-center gap-3 text-[clamp(15px,1.05vw,19px)] font-medium text-ink-3">
                {badge}{count?.includes(" of ") && <span className="tabular-nums">of {r.last}</span>}{chapter}
              </div>
            )}
            <div className={`flex items-baseline gap-4 font-semibold leading-[1.08] tracking-tight ${full ? "text-[clamp(52px,5vw,96px)]" : "text-[clamp(30px,2.4vw,44px)]"}`}>
              {wide && <span className="relative -top-1.5 flex items-center gap-3 text-[clamp(15px,1.05vw,19px)] font-medium text-ink-3">{badge}{count?.includes(" of ") && <span className="tabular-nums">of {r.last}</span>}{chapter}</span>}{step.headline}
            </div>
            {!wide && notes}
          </motion.div>
        </AnimatePresence>
        <div className={`flex items-center gap-4 ${wide ? "mt-3" : "mt-6"}`}>
          {wide && <div className="min-w-0 flex-1">{notes}</div>}
          {controls}
        </div>
      </motion.div>
    </motion.div>
  );
}

/** Types the idea over the idea box's input as a picture only: the input itself is never changed or submitted. */
function Typing({ target, text, still }: { target: string; text: string; still: boolean }) {
  const [box, setBox] = useState<{ x: number; y: number; w: number; h: number; bg: string; font: string } | null>(null);
  const [n, setN] = useState(still ? text.length : 0);
  useEffect(() => {
    let raf = 0;
    const t0 = performance.now();
    const tick = () => {
      const el = document.querySelector<HTMLElement>(`${target} input, ${target} textarea`);
      if (el) {
        const r = el.getBoundingClientRect();
        let bg = "transparent";
        for (let p: HTMLElement | null = el; p && /transparent|rgba\(0, 0, 0, 0\)/.test(bg); p = p.parentElement) bg = getComputedStyle(p).backgroundColor;
        const next = { x: r.left, y: r.top, w: r.width, h: r.height, bg, font: getComputedStyle(el).font };
        setBox((b) => (b && JSON.stringify(b) === JSON.stringify(next) ? b : next));
      }
      if (!still) setN(Math.min(text.length, Math.floor(((performance.now() - t0 - 400) / 2600) * text.length)));
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, text, still]);
  if (!box) return null;
  return (
    <div aria-hidden className="absolute z-[1] flex items-center overflow-hidden whitespace-nowrap text-ink" style={{ left: box.x, top: box.y, width: box.w, height: box.h, background: box.bg, font: box.font }}>
      {text.slice(0, Math.max(0, n))}
      <span className={`ml-0.5 inline-block h-[1.1em] w-[2px] bg-accent ${still ? "" : "animate-pulse"}`} />
    </div>
  );
}
