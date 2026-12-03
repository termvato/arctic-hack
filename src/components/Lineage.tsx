"use client";
import { motion } from "motion/react";
import { useMemo } from "react";
import type { Variant } from "@/contracts";
import { fmtEur } from "./Label";
import { changedParams, formatOf, PARAM_COLOR, truncate, versionTitle, type Param } from "./whatMattered";
import { lineage, type LNode } from "./lineageLayout";
import { SPRING } from "./springs";

const W = 196, H = 96, GX = 28, ROW = 136, LEFT = 128, TOP = 8;
const tagW = (p: string) => p.length * 6.6 + 12;
const x = (col: number) => LEFT + col * (W + GX);
const y = (row: number) => TOP + row * ROW;

const WORD: Record<LNode["kind"], string> = { winner: "winner", live: "on sale", benched: "benched", dead: "died" };

function Node({ n, row, sales, views, i, changed }: { n: LNode; row: number; sales: number; views: number; i: number; changed: Param[] }) {
  const { v, kind } = n;
  const status = kind === "winner" ? `winner · bred ${n.bred}` : kind === "dead" ? `✕ died · ${sales} of ${views}` : WORD[kind];
  const stroke = kind === "winner" || kind === "live" ? "var(--accent)" : kind === "dead" ? "rgba(255,69,58,0.45)" : "var(--hairline)";
  return (
    // Position on a plain group: motion owns the inner group's transform for the rise, so it can't overwrite the layout.
    <g transform={`translate(${x(n.col)}, ${y(row)})`}>
    <motion.g initial={{ opacity: 0, y: 8 }} animate={{ opacity: kind === "dead" ? 0.5 : 1, y: 0 }} transition={{ ...SPRING, delay: i * 0.02 }}>
      <title>{`${versionTitle(v)}\n${sales} sold of ${views} agent buyer visits (measured)`}</title>
      <rect width={W} height={H} rx={16} fill={kind === "winner" ? "rgba(41,151,255,0.14)" : "var(--card-2)"} stroke={stroke} strokeWidth={kind === "winner" ? 2 : 1.25} style={kind === "winner" ? { filter: "drop-shadow(0 0 10px rgba(41,151,255,0.45))" } : undefined} />
      <text x={14} y={26} fill="var(--ink)" fontSize={16} fontWeight={600}>{truncate(v.audience, 21)}</text>
      {sales > 0 && <text x={W - 14} y={66} textAnchor="end" fill="var(--sale)" fontSize={14} fontWeight={600}>{sales} sold</text>}
      <text x={14} y={46} fill="var(--ink-2)" fontSize={14}>{truncate(formatOf(v), 14)} · {fmtEur(v.price_cents)}</text>
      <text x={14} y={66} fill={kind === "winner" || kind === "live" ? "var(--ink)" : kind === "dead" ? "var(--death)" : "var(--ink-2)"} fontSize={13} fontWeight={500}>{status}</text>
      {changed.map((p, j) => (
        <g key={p} transform={`translate(${14 + changed.slice(0, j).reduce((a, q) => a + tagW(q) + 6, 0)}, 74)`}>
          <rect width={tagW(p)} height={16} rx={8} fill="none" stroke={PARAM_COLOR[p]} strokeOpacity={0.45} />
          <text x={6} y={12} fill={PARAM_COLOR[p]} fontSize={11} fontWeight={500}>{p}</text>
        </g>
      ))}
    </motion.g>
    </g>
  );
}

/** One idea's family tree: a row per generation, only the products that went on sale, a line from each parent to its child. */
export function Lineage({ variants, salesBy, viewsBy }: { variants: Variant[]; salesBy: Map<string, number>; viewsBy: Map<string, number> }) {
  const L = useMemo(() => lineage(variants), [variants]);
  if (!L.rows.length) return <div className="grid h-full place-items-center text-xl text-ink-3">No generations yet.</div>;
  const rowOf = new Map(L.rows.flatMap((r, ri) => r.nodes.map((n) => [n.v.id, { n, ri }] as const)));
  const byId = new Map(variants.map((v) => [v.id, v]));
  const VW = LEFT + L.cols * (W + GX), VH = TOP + L.rows.length * ROW;
  return (
    <svg viewBox={`0 0 ${VW} ${VH}`} width="100%" style={{ maxWidth: VW * 1.15 }} className="mx-auto block">
      {L.rows.map((r, ri) => (
        <g key={r.gen}>
          <text x={0} y={y(ri) + 34} fill="var(--ink)" fontSize={18} fontWeight={600}>Gen {r.gen}</text>
          <text x={0} y={y(ri) + 56} fill="var(--ink-3)" fontSize={12}>{r.nodes.length} on sale</text>
          {r.untested > 0 && <text x={0} y={y(ri) + 72} fill="var(--ink-3)" fontSize={12}>{r.untested} untested</text>}
        </g>
      ))}
      {L.edges.map((e) => {
        const a = rowOf.get(e.from)!, b = rowOf.get(e.to)!;
        const x1 = x(a.n.col) + W / 2, y1 = y(a.ri) + H, x2 = x(b.n.col) + W / 2, y2 = y(b.ri);
        const my = (y1 + y2) / 2;
        return <path key={`${e.from}-${e.to}`} d={`M${x1},${y1} C${x1},${my} ${x2},${my} ${x2},${y2}`} fill="none" stroke={e.winner ? "var(--accent)" : "var(--hairline)"} strokeOpacity={e.dead ? 0.35 : 0.8} strokeWidth={e.winner ? 2 : 1.25} />;
      })}
      {L.rows.map((r, ri) => r.nodes.map((n, i) => <Node key={n.v.id} n={n} row={ri} changed={n.v.parent_id ? changedParams(n.v, byId.get(n.v.parent_id)) : []} sales={salesBy.get(n.v.id) ?? 0} views={viewsBy.get(n.v.id) ?? 0} i={i} />))}
    </svg>
  );
}
