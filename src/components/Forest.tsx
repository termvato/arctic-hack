"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import type { Need, Tree, Variant } from "@/contracts";
import { layoutForest, type Branch, type Item } from "./forestLayout";
import { fmtEur, fmtPct } from "./Label";

const PAD = 28;
const GUTTER = 96; // left column for the generation labels
const COLORS: Record<Variant["status"], { fill: string; stroke: string; text: string }> = {
  sim: { fill: "#27272a", stroke: "#52525b", text: "#d4d4d8" },
  live: { fill: "#3b2a06", stroke: "#f59e0b", text: "#fde68a" },
  winner: { fill: "#052e1a", stroke: "#22c55e", text: "#bbf7d0" },
  dead: { fill: "#2a0d0d", stroke: "#ef4444", text: "#fecaca" },
};

// Kept here (not globals.css) so the dashboard stays inside src/components.
const CSS = `
.forest-branch { transform-box: view-box; animation: branch-grow 900ms cubic-bezier(0.2, 0.8, 0.2, 1) both; }
.forest-branch.fresh .branch-label { stroke: #fbbf24; stroke-width: 4; animation: branch-glow 1.2s ease-in-out infinite; }
.branch-new { animation: branch-glow 1.2s ease-in-out infinite; }
.branch-label { cursor: pointer; transition: stroke 300ms ease, fill 300ms ease; }
.forest-branch:not(.selected) .branch-label:hover { stroke: #a1a1aa; }
.branch-target { outline: none; }
.branch-target:focus-visible .branch-label { stroke: #7dd3fc; stroke-width: 4; }
@keyframes branch-grow { from { opacity: 0; transform: translateY(-40px); } to { opacity: 1; transform: none; } }
@keyframes branch-glow { 0%, 100% { filter: drop-shadow(0 0 3px #fbbf24); } 50% { filter: drop-shadow(0 0 22px #fbbf24); } }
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
  const c = COLORS[it.status];
  const v = it.members[0];
  const sales = it.members.reduce((a, m) => a + (salesBy.get(m.id) ?? 0), 0);
  const tiny = it.kind === "dot" || it.kind === "dotchip";
  return (
    <g className={`tree-node status-${it.status}`} style={{ transform: `translate(${it.x + PAD}px, ${it.y + PAD}px)` }}>
      <g className="tree-node-enter">
        <title>{tip(it, salesBy)}</title>
        <rect className="tree-node-box" width={it.w} height={it.h} rx={tiny ? 4 : it.kind === "full" ? 12 : 10} fill={c.fill} stroke={c.stroke} strokeWidth={tiny ? 1.5 : 2} />
        {/* Re-keyed on every new sale so the flash animation replays. */}
        {sales > 0 && <rect key={`flash-${sales}`} className="tree-node-flash" width={it.w} height={it.h} rx={tiny ? 4 : 12} />}
        {it.kind === "full" && (
          <>
            {wrap(v.title, 14, 3).map((line, i) => (
              <text key={i} x={8} y={18 + i * 16} fill={c.text} fontSize={13} fontWeight={600}>
                {line}
              </text>
            ))}
            <text x={8} y={76} fill="#fafafa" fontSize={19} fontWeight={700}>
              {fmtEur(v.price_cents)}
            </text>
            <text x={it.w - 8} y={76} textAnchor="end" fill="#7dd3fc" fontSize={13}>
              {v.sim ? fmtPct(v.sim.p_buy) : "–"}
            </text>
            <text x={8} y={101} fill="#a1a1aa" fontSize={12}>
              {v.status}
            </text>
            <text x={it.w - 8} y={101} textAnchor="end" fill="#86efac" fontSize={13} fontWeight={600}>
              {sales} {sales === 1 ? "sale" : "sales"}
            </text>
          </>
        )}
        {it.kind === "small" && (
          <>
            <text x={it.w / 2} y={24} textAnchor="middle" fill={c.text} fontSize={15} fontWeight={600}>
              {fmtEur(v.price_cents)}
            </text>
            <text x={it.w / 2} y={44} textAnchor="middle" fill="#7dd3fc" fontSize={13}>
              {v.sim ? fmtPct(v.sim.p_buy) : "–"}
            </text>
          </>
        )}
        {it.kind === "chip" && (
          <>
            <text x={it.w / 2} y={20} textAnchor="middle" fill={c.text} fontSize={17} fontWeight={700}>
              ×{it.members.length}
            </text>
            <text x={it.w / 2} y={36} textAnchor="middle" fill="#a1a1aa" fontSize={11}>
              {it.status}
            </text>
          </>
        )}
        {it.kind === "dotchip" && (
          <text x={it.w / 2} y={12} textAnchor="middle" fill={c.text} fontSize={11} fontWeight={700}>
            ×{it.members.length}
          </text>
        )}
      </g>
    </g>
  );
}

function BranchLabel({ b, sales, fresh, onSelect }: { b: Branch; sales: number; fresh: boolean; onSelect: () => void }) {
  const text = b.need?.text ?? b.tree.title;
  const chars = b.expanded ? 32 : 18;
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
      <rect className="branch-label" width={b.w} height={b.h} rx={12} fill={b.expanded ? "#022c22" : "#18181b"} stroke={b.expanded ? "#34d399" : "#3f3f46"} strokeWidth={b.expanded ? 3 : 1.5} />
      <text x={10} y={16} fill={b.tree.origin === "founder" ? "#fbbf24" : "#a78bfa"} fontSize={10} fontWeight={700} letterSpacing={1}>
        {b.tree.origin.toUpperCase()}
      </text>
      <text x={b.w - 10} y={16} textAnchor="end" fill="#71717a" fontSize={10}>
        gen {b.tree.generation} · {sales} sales
      </text>
      {fresh && (
        <g className="branch-new" style={{ transform: `translate(${b.w / 2 - 30}px, -14px)` }}>
          <rect width={60} height={22} rx={11} fill="#fbbf24" />
          <text x={30} y={16} textAnchor="middle" fill="#000" fontSize={13} fontWeight={800}>
            NEW
          </text>
        </g>
      )}
      {wrap(text, chars, 2).map((line, i) => (
        <text key={i} x={10} y={36 + i * 17} fill={b.expanded ? "#ecfdf5" : "#d4d4d8"} fontSize={b.expanded ? 15 : 13} fontWeight={b.expanded ? 700 : 500}>
          {line}
        </text>
      ))}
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
  onSelect: (id: string) => void;
}) {
  const { trees, needs, variants, salesBy, selectedId, fresh, onSelect } = props;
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
  const scale = size.w ? Math.max(0.5, Math.min(1.4, size.w / W, size.h / H)) : 1;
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

  return (
    <div ref={box} className="flex h-full w-full overflow-auto">
      <style>{CSS}</style>
      {!trees.length ? (
        <div className="m-auto text-zinc-500">No ideas yet. Type one above and press Start.</div>
      ) : (
        <svg width={W * scale} height={H * scale} viewBox={`${-GUTTER} 0 ${W} ${H}`} className="m-auto block shrink-0">
          {Array.from({ length: f.generations }, (_, g) => (
            <g key={g}>
              <line x1={-GUTTER + 4} x2={f.width + PAD * 2} y1={f.rowY(g) + PAD - 14} y2={f.rowY(g) + PAD - 14} stroke="#27272a" strokeDasharray="4 6" />
              <text x={-GUTTER + 4} y={f.rowY(g) + PAD + 14} fill="#71717a" fontSize={15}>
                gen {g}
              </text>
            </g>
          ))}
          {f.edges
            .filter((e) => e.status === "branch")
            .map((e) => {
              const my = (e.y1 + e.y2) / 2;
              const sel = e.tree_id === selectedId;
              return (
                <path
                  key={e.id}
                  d={`M${e.x1 + PAD},${e.y1 + PAD} C${e.x1 + PAD},${my + PAD} ${e.x2 + PAD},${my + PAD} ${e.x2 + PAD},${e.y2 + PAD}`}
                  fill="none"
                  stroke={sel ? "#34d399" : "#52525b"}
                  strokeWidth={sel ? 4 : 2.5}
                  className="tree-edge"
                />
              );
            })}
          <g style={{ transform: `translate(${f.root.x + PAD}px, ${f.root.y + PAD}px)` }} className="tree-node">
            <rect width={f.root.w} height={f.root.h} rx={23} fill="#052e1a" stroke="#34d399" strokeWidth={2.5} />
            <text x={f.root.w / 2} y={30} textAnchor="middle" fill="#6ee7b7" fontSize={22} fontWeight={900} letterSpacing={1}>
              Primordial
            </text>
          </g>
          {f.branches.map((b) => (
            <g key={b.tree.id} className={`forest-branch${b.expanded ? " selected" : ""}${fresh.has(b.tree.id) ? " fresh" : ""}`}>
              {f.edges
                .filter((e) => e.tree_id === b.tree.id && e.status !== "branch")
                .map((e) => {
                  const my = (e.y1 + e.y2) / 2;
                  return (
                    <path
                      key={e.id}
                      className={`tree-edge status-${e.status}`}
                      d={`M${e.x1 + PAD},${e.y1 + PAD} C${e.x1 + PAD},${my + PAD} ${e.x2 + PAD},${my + PAD} ${e.x2 + PAD},${e.y2 + PAD}`}
                      fill="none"
                      stroke={COLORS[e.status as Variant["status"]].stroke}
                      strokeWidth={b.expanded ? 2 : 1.2}
                    />
                  );
                })}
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
        </svg>
      )}
    </div>
  );
}
