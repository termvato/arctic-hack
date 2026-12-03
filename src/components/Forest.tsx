"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import type { Need, Tree, Variant } from "@/contracts";
import { layoutForest, type Branch, type Item } from "./forestLayout";
import { fmtEur, fmtPct } from "./Label";
import type { Visit } from "./market";
import { motion } from "motion/react";
import { SPRING } from "./springs";

const PAD = 28;
const GUTTER = 84; // left column for the generation labels
const INK = "var(--ink)";
const HAIR = "var(--hairline)";
// Variants are white and grey dots; colour only for events (live/winner accent, death red).
const DOT: Record<Variant["status"], { fill: string; stroke: string; sw: number }> = {
  sim: { fill: "var(--card)", stroke: "var(--ink-3)", sw: 1.25 },
  live: { fill: "var(--card)", stroke: "var(--accent)", sw: 3 },
  winner: { fill: "var(--accent)", stroke: "var(--accent)", sw: 1.25 },
  dead: { fill: "var(--death)", stroke: "var(--death)", sw: 1 },
};
const R: Record<Item["kind"], number> = { full: 15, small: 10, chip: 7, dot: 6, dotchip: 5 };
const CY: Record<Item["kind"], number> = { full: 18, small: 12, chip: 9, dot: 8, dotchip: 9 };

// Kept here (not globals.css) so the forest component is self-contained.
const CSS = `
.forest-branch { transform-box: view-box; animation: branch-grow 900ms var(--spring) both; }
.branch-target { cursor: pointer; outline: none; }
.branch-target:hover .branch-text { fill: ${INK}; }
.branch-target:focus-visible .branch-hit { stroke: ${INK}; stroke-width: 1.5; }
.forest-branch.fresh .branch-rule { stroke: var(--accent); animation: branch-blink 1.2s ease-in-out infinite; }
/* Starts mostly visible: the judge's branch must never wait on an animation to be seen. */
@keyframes branch-grow { from { opacity: 0.45; transform: translateY(-24px); } to { opacity: 1; transform: none; } }
@keyframes branch-blink { 0%, 100% { opacity: 1; } 50% { opacity: 0.25; } }
`;

const clip = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1) + "…" : s);
function wrap(s: string, n: number, max: number): string[] {
  const lines = [""];
  for (const w of s.split(/\s+/)) {
    const cur = lines[lines.length - 1];
    if (!cur || (cur + " " + w).length <= n) lines[lines.length - 1] = cur ? `${cur} ${w}` : w;
    else lines.push(w);
  }
  return lines.length > max ? [...lines.slice(0, max - 1), clip(lines.slice(max - 1).join(" "), n)] : lines.map((l) => clip(l, n));
}

function tip(it: Item, salesBy: Map<string, number>) {
  return it.members
    .slice(0, 12)
    .map((v) => `${v.title} · ${fmtEur(v.price_cents)} · p_buy ${v.sim ? fmtPct(v.sim.p_buy) : "–"} (modelled) · ${salesBy.get(v.id) ?? 0} sales (measured) · ${v.status}${v.mutation ? ` · ${v.mutation}` : ""}`)
    .concat(it.members.length > 12 ? [`… and ${it.members.length - 12} more`] : [])
    .join("\n");
}

function ItemNode({ it, salesBy }: { it: Item; salesBy: Map<string, number> }) {
  const c = DOT[it.status];
  const v = it.members[0];
  const sales = it.members.reduce((a, m) => a + (salesBy.get(m.id) ?? 0), 0);
  // Pop only for sales that arrive while the screen is watched, not for history on page load.
  const [mountSales] = useState(sales);
  const cx = it.w / 2;
  const cy = CY[it.kind];
  const r = R[it.kind];
  return (
    <g className={`tree-node status-${it.status}`} style={{ transform: `translate(${it.x + PAD}px, ${it.y + PAD}px)` }}>
      <g className="tree-node-enter">
        <title>{tip(it, salesBy)}</title>
        <rect width={it.w} height={it.h} fill="transparent" />
        {it.status === "live" && <circle className="tree-ring" cx={cx} cy={cy} r={r} fill="none" stroke="var(--accent)" strokeWidth={1.5} />}
        <circle className="tree-dot" cx={cx} cy={cy} r={r} fill={c.fill} stroke={c.stroke} strokeWidth={c.sw} />
        {/* Re-keyed on every new sale so the green pop replays. */}
        {sales > mountSales && <circle key={`flash-${sales}`} className="tree-node-flash" cx={cx} cy={cy} r={r} fill="none" stroke="var(--sale)" strokeWidth={3} />}
        {it.kind === "full" && (
          <>
            <text x={cx} y={56} textAnchor="middle" fill={INK} fontSize={19} fontWeight={600} letterSpacing={-0.3}>
              {fmtEur(v.price_cents)}
            </text>
            <text x={cx} y={73} textAnchor="middle" fill="var(--ink-2)" fontSize={14}>
              {v.sim ? fmtPct(v.sim.p_buy) : "–"}
            </text>
          </>
        )}
        {it.kind === "small" && (
          <text x={cx} y={42} textAnchor="middle" fill="var(--ink-2)" fontSize={14}>
            {fmtEur(v.price_cents)}
          </text>
        )}
        {(it.kind === "chip" || it.kind === "dotchip") && (
          <text x={cx} y={it.kind === "chip" ? 32 : 13} dx={it.kind === "dotchip" ? 9 : 0} textAnchor={it.kind === "chip" ? "middle" : "start"} fill="var(--ink-2)" fontSize={it.kind === "chip" ? 15 : 12}>
            ×{it.members.length}
          </text>
        )}
      </g>
    </g>
  );
}

function BranchLabel({ b, sales, fresh, onSelect }: { b: Branch; sales: number; fresh: boolean; onSelect: () => void }) {
  const text = b.need?.text ?? b.tree.title;
  const chars = b.expanded ? 30 : 17;
  return (
    <g
      className="branch-target"
      style={{ transform: `translate(${b.x + PAD}px, ${b.y + PAD}px)` }}
      onClick={onSelect}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onSelect();
        }
      }}
      tabIndex={0}
      role="button"
      aria-pressed={b.expanded}
      aria-label={`Select ${b.tree.title}`}
    >
      <title>{`${text}\n${b.tree.origin} · generation ${b.tree.generation} · ${sales} sales (measured)\nclick to select`}</title>
      <rect className="branch-hit" width={b.w} height={b.h} rx={8} fill="transparent" />
      <text x={b.w / 2} y={14} textAnchor="middle" fill={fresh ? "var(--accent)" : "var(--ink-3)"} fontSize={12} fontWeight={600} letterSpacing={1.2}>
        {fresh ? "NEW" : b.tree.origin.toUpperCase()}
      </text>
      {wrap(text, chars, 2).map((line, i) => (
        <text key={i} className="branch-text" x={b.w / 2} y={37 + i * 21} textAnchor="middle" fill={b.expanded ? INK : "var(--ink-2)"} fontSize={b.expanded ? 19 : 15} fontWeight={b.expanded ? 600 : 400} letterSpacing={b.expanded ? -0.3 : 0}>
          {line}
        </text>
      ))}
      {(b.expanded || fresh) && <line className="branch-rule" x1={b.w / 2 - 24} x2={b.w / 2 + 24} y1={b.h - 2} y2={b.h - 2} stroke={INK} strokeWidth={2} />}
    </g>
  );
}

/** A soft tinted card behind the selected branch, from its label down to its lowest node. It glides on a spring when
 * the selection moves, and glows a little brighter while the branch is new, so the judge's idea is obvious at once. */
function BranchBackdrop({ b, items, fresh }: { b: Branch; items: Item[]; fresh: boolean }) {
  const xs = [b.x, ...items.map((it) => it.x)];
  const xe = [b.x + b.w, ...items.map((it) => it.x + it.w)];
  const ye = [b.y + b.h, ...items.map((it) => it.y + it.h)];
  const m = 14;
  const x = Math.min(...xs) + PAD - m, y = b.y + PAD - m;
  const w = Math.max(...xe) - Math.min(...xs) + 2 * m, h = Math.max(...ye) - b.y + 2 * m;
  return (
    <motion.rect
      initial={false}
      animate={{ x, y, width: w, height: h, fillOpacity: fresh ? 0.11 : 0.045, strokeOpacity: fresh ? 0.35 : 0 }}
      transition={{ ...SPRING, fillOpacity: { duration: 1.2 }, strokeOpacity: { duration: 1.2 } }}
      rx={18}
      fill="var(--accent)"
      stroke="var(--accent)"
      strokeWidth={1.5}
      pointerEvents="none"
    />
  );
}

/** Buyer visits for the selected branch: each dot flies from the branch label to its variant and settles around it. */
function Visits({ visits, items, from }: { visits: Visit[]; items: Item[]; from: { x: number; y: number } }) {
  const at = new Map<string, Item>();
  for (const it of items) for (const m of it.members) at.set(m.id, it);
  const seen = new Map<string, number>();
  return (
    <g>
      {visits.map((v) => {
        const it = at.get(v.variant_id);
        if (!it) return null;
        const k = seen.get(it.id) ?? 0;
        seen.set(it.id, k + 1);
        const a = k * 2.39996 - Math.PI / 2;
        const rr = R[it.kind] + 10 + 5 * Math.sqrt(k);
        const x = it.x + PAD + it.w / 2 + Math.cos(a) * rr;
        const y = it.y + PAD + CY[it.kind] + Math.sin(a) * rr * 0.8;
        const sim = v.kind === "sim";
        return (
          <circle
            key={v.id}
            className={`visit${v.buy ? " buy" : ""}`}
            cx={x}
            cy={y}
            r={5}
            fill={sim ? "var(--card)" : "var(--ink-2)"}
            stroke={sim ? "var(--ink-2)" : "var(--ink-2)"}
            strokeWidth={1}
            style={{ ["--dx" as string]: `${from.x - x}px`, ["--dy" as string]: `${from.y - y}px`, ["--d" as string]: `${v.delayMs}ms` }}
          >
            <title>{`${sim ? "simulated" : "agent"} · ${v.who}\n${v.buy ? "bought" : "passed"}: ${v.reason || "no reason given"}`}</title>
          </circle>
        );
      })}
    </g>
  );
}

export function Forest(props: {
  trees: Tree[];
  needs: Need[];
  variants: Variant[];
  salesBy: Map<string, number>;
  selectedId: string | undefined;
  fresh: Set<string>;
  visits: Visit[];
  onSelect: (id: string) => void;
}) {
  const { trees, needs, variants, salesBy, selectedId, fresh, visits, onSelect } = props;
  const f = useMemo(() => layoutForest({ trees, needs, variants, selectedId }), [trees, needs, variants, selectedId]);
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const W = f.width + PAD * 2 + GUTTER;
  const H = f.height + PAD * 2;
  // Fit the whole forest on the projector, but never shrink text below 50%; scroll beyond that.
  const scale = size.w ? Math.max(0.5, Math.min(1.6, size.w / W, size.h / H)) : 1;
  // When the forest is wider than the screen, keep the selected (or newly grown) branch in view.
  const focus = f.branches.find((b) => b.expanded);
  const focusId = focus?.tree.id;
  const focusX = focus ? Math.round((focus.x + focus.w / 2 + PAD + GUTTER) * scale) : 0;
  useEffect(() => {
    const el = box.current;
    if (el && focusId && el.scrollWidth > el.clientWidth) el.scrollTo({ left: focusX - el.clientWidth / 2, behavior: "smooth" });
  }, [focusId, focusX]);
  const salesByTree = useMemo(() => {
    const m = new Map<string, number>();
    for (const v of variants) m.set(v.tree_id, (m.get(v.tree_id) ?? 0) + (salesBy.get(v.id) ?? 0));
    return m;
  }, [variants, salesBy]);
  const curve = (x1: number, y1: number, x2: number, y2: number) => {
    const my = (y1 + y2) / 2 + PAD;
    return `M${x1 + PAD},${y1 + PAD} C${x1 + PAD},${my} ${x2 + PAD},${my} ${x2 + PAD},${y2 + PAD}`;
  };

  return (
    <div ref={box} className="flex h-full w-full overflow-auto">
      <style>{CSS}</style>
      {!trees.length ? (
        <div className="m-auto text-xl text-ink-3">Type an idea to plant the first branch.</div>
      ) : (
        <svg width={W * scale} height={H * scale} viewBox={`${-GUTTER} 0 ${W} ${H}`} className="m-auto block shrink-0">
          {Array.from({ length: f.generations }, (_, g) => (
            <g key={g}>
              <line x1={-GUTTER + 4} x2={f.width + PAD * 2} y1={f.rowY(g) + PAD - 16} y2={f.rowY(g) + PAD - 16} stroke="var(--hairline)" />
              <text x={-GUTTER + 4} y={f.rowY(g) + PAD + 16} fill="var(--ink-3)" fontSize={15}>
                gen {g}
              </text>
            </g>
          ))}
          {focus && <BranchBackdrop b={focus} items={f.items.filter((it) => it.tree_id === focus.tree.id)} fresh={fresh.has(focus.tree.id)} />}
          {f.edges
            .filter((e) => e.status === "branch")
            .map((e) => (
              <path key={e.id} d={curve(e.x1, e.y1, e.x2, e.y2)} fill="none" stroke={e.tree_id === selectedId ? INK : HAIR} strokeWidth={1.5} className="tree-edge" />
            ))}
          <g style={{ transform: `translate(${f.root.x + PAD}px, ${f.root.y + PAD}px)` }}>
            <text x={f.root.w / 2} y={28} textAnchor="middle" fill={INK} fontSize={24} fontWeight={600} letterSpacing={-0.3}>
              Primordial
            </text>
          </g>
          {f.branches.map((b) => (
            <g key={b.tree.id} className={`forest-branch${b.expanded ? " selected" : ""}${fresh.has(b.tree.id) ? " fresh" : ""}`}>
              {f.edges
                .filter((e) => e.tree_id === b.tree.id && e.status !== "branch")
                .map((e) => (
                  <path key={e.id} className="tree-edge" d={curve(e.x1, e.y1, e.x2, e.y2)} fill="none" stroke={e.status === "dead" ? "var(--hairline)" : HAIR} strokeWidth={b.expanded ? 1.25 : 1} />
                ))}
              <BranchLabel b={b} sales={salesByTree.get(b.tree.id) ?? 0} fresh={fresh.has(b.tree.id)} onSelect={() => onSelect(b.tree.id)} />
              <g onClick={() => onSelect(b.tree.id)} style={{ cursor: b.expanded ? "default" : "pointer" }}>
                {f.items
                  .filter((it) => it.tree_id === b.tree.id)
                  .map((it) => (
                    <ItemNode key={it.id} it={it} salesBy={salesBy} />
                  ))}
              </g>
            </g>
          ))}
          {focus && <Visits visits={visits} items={f.items.filter((it) => it.tree_id === focus.tree.id)} from={{ x: focus.x + PAD + focus.w / 2, y: focus.y + PAD + focus.h }} />}
        </svg>
      )}
    </div>
  );
}
