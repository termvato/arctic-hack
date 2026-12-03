"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import type { Variant } from "@/contracts";
import { layoutTree, type Placed } from "./treeLayout";
import { fmtEur, fmtPct } from "./Label";

const NODE_W = 152;
const NODE_H = 96;
const COL_W = NODE_W + 12;
const SMALL = 56;
const SMALL_W = SMALL + 8;
const ROW_H = 160;
const PAD = 24;

const COLORS: Record<Variant["status"], { fill: string; stroke: string; text: string }> = {
  sim: { fill: "#27272a", stroke: "#52525b", text: "#d4d4d8" },
  live: { fill: "#3b2a06", stroke: "#f59e0b", text: "#fde68a" },
  winner: { fill: "#052e1a", stroke: "#22c55e", text: "#bbf7d0" },
  dead: { fill: "#2a0d0d", stroke: "#ef4444", text: "#fecaca" },
};

const clip = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1) + "…" : s);

/** Up to two lines of about n characters, broken on spaces. */
function wrap(s: string, n: number): string[] {
  const words = s.split(/\s+/);
  const lines = [""];
  for (const w of words) {
    const cur = lines[lines.length - 1];
    if (!cur || (cur + " " + w).length <= n) lines[lines.length - 1] = cur ? `${cur} ${w}` : w;
    else lines.push(w);
  }
  return lines.length > 2 ? [lines[0], clip(lines.slice(1).join(" "), n)] : lines.map((l) => clip(l, n));
}

function Node({ n, sales }: { n: Placed; sales: number }) {
  const { v, compact } = n;
  const c = COLORS[v.status];
  const w = compact ? SMALL : NODE_W;
  const h = compact ? SMALL : NODE_H;
  const tip = `${v.title}\n${fmtEur(v.price_cents)} · p_buy ${v.sim ? fmtPct(v.sim.p_buy) : "–"} (modelled) · ${sales} sales (measured)\nstatus: ${v.status}${v.mutation ? `\nmutation: ${v.mutation}` : ""}`;
  return (
    <g className={`tree-node status-${v.status}`} style={{ transform: `translate(${n.x - w / 2 + PAD}px, ${n.y + PAD}px)` }}>
      <g className="tree-node-enter">
        <title>{tip}</title>
        <rect className="tree-node-box" width={w} height={h} rx={compact ? 10 : 12} fill={c.fill} stroke={c.stroke} strokeWidth={2} />
        {/* Re-keyed on every new sale so the flash animation replays. */}
        {sales > 0 && <rect key={`flash-${sales}`} className="tree-node-flash" width={w} height={h} rx={12} />}
        {compact ? (
          <>
            <text x={w / 2} y={24} textAnchor="middle" fill={c.text} fontSize={15} fontWeight={600}>
              {fmtEur(v.price_cents)}
            </text>
            <text x={w / 2} y={44} textAnchor="middle" fill="#7dd3fc" fontSize={13}>
              {v.sim ? fmtPct(v.sim.p_buy) : "–"}
            </text>
          </>
        ) : (
          <>
            {wrap(v.title, 19).map((line, i) => (
              <text key={i} x={10} y={20 + i * 17} fill={c.text} fontSize={14} fontWeight={600}>
                {line}
              </text>
            ))}
            <text x={10} y={64} fill="#fafafa" fontSize={19} fontWeight={700}>
              {fmtEur(v.price_cents)}
            </text>
            <text x={NODE_W - 10} y={63} textAnchor="end" fill="#7dd3fc" fontSize={14}>
              p_buy {v.sim ? fmtPct(v.sim.p_buy) : "–"}
            </text>
            <text x={10} y={86} fill="#a1a1aa" fontSize={13}>
              {v.status}
            </text>
            <text x={NODE_W - 10} y={86} textAnchor="end" fill="#86efac" fontSize={13} fontWeight={600}>
              {sales} {sales === 1 ? "sale" : "sales"}
            </text>
          </>
        )}
      </g>
    </g>
  );
}

export function FamilyTree({ variants, salesBy }: { variants: Variant[]; salesBy: Map<string, number> }) {
  const { nodes, edges, width, height } = useMemo(() => layoutTree(variants, COL_W, ROW_H, SMALL_W, SMALL + 8), [variants]);
  const box = useRef<HTMLDivElement>(null);
  const [boxSize, setBoxSize] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setBoxSize({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const W = width + PAD * 2;
  const H = height - ROW_H + NODE_H + PAD * 2;
  // Fit the whole tree on the projector, but never shrink text below ~55%; scroll beyond that.
  const fit = Math.min(boxSize.w / W, boxSize.h / H);
  const scale = boxSize.w ? Math.max(0.6, Math.min(1.4, fit)) : 1;
  const gens = Math.round(height / ROW_H);

  return (
    <div ref={box} className="flex h-full w-full overflow-auto">
      {!variants.length ? (
        <div className="grid h-full place-items-center text-zinc-500">No variants yet. Start a tree on the left.</div>
      ) : (
      <svg width={W * scale} height={H * scale} viewBox={`0 0 ${W} ${H}`} className="m-auto block shrink-0">
        {Array.from({ length: gens }, (_, g) => (
          <text key={g} x={4} y={g * ROW_H + PAD - 6} fill="#71717a" fontSize={13}>
            generation {g}
          </text>
        ))}
        {edges.map(({ from, to }) => {
          const fh = from.compact ? SMALL : NODE_H;
          const x1 = from.x + PAD, y1 = from.y + PAD + fh;
          const x2 = to.x + PAD, y2 = to.y + PAD;
          const my = (y1 + y2) / 2;
          return (
            <path
              key={to.v.id}
              className={`tree-edge status-${to.v.status}`}
              d={`M${x1},${y1} C${x1},${my} ${x2},${my} ${x2},${y2}`}
              fill="none"
              stroke={COLORS[to.v.status].stroke}
              strokeWidth={2}
            />
          );
        })}
        {nodes.map((n) => (
          <Node key={n.v.id} n={n} sales={salesBy.get(n.v.id) ?? 0} />
        ))}
      </svg>
      )}
    </div>
  );
}
