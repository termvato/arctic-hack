"use client";
import { useMemo } from "react";
import QRCode from "qrcode";
import type { Variant } from "@/contracts";
import { fmtEur, Label } from "./Label";

/** QR as SVG with the standard 4-module quiet zone. */
function Qr({ text, size = 124 }: { text: string; size?: number }) {
  const { path, n } = useMemo(() => {
    const m = QRCode.create(text, { errorCorrectionLevel: "M" }).modules;
    let d = "";
    for (let r = 0; r < m.size; r++) for (let c = 0; c < m.size; c++) if (m.get(r, c)) d += `M${c + 4},${r + 4}h1v1h-1z`;
    return { path: d, n: m.size + 8 };
  }, [text]);
  return (
    <svg width={size} height={size} viewBox={`0 0 ${n} ${n}`} shapeRendering="crispEdges" className="shrink-0 rounded bg-white">
      <path d={path} fill="#000" />
    </svg>
  );
}

export function LiveCards({ variants, salesBy, viewsBy }: { variants: Variant[]; salesBy: Map<string, number>; viewsBy: Map<string, number> }) {
  const live = variants.filter((v) => v.status === "live").sort((a, b) => b.generation - a.generation || (salesBy.get(b.id) ?? 0) - (salesBy.get(a.id) ?? 0));
  if (!live.length) return <div className="text-sm text-zinc-500">Nothing live right now.</div>;
  return (
    <div className="flex flex-col gap-3">
      {live.map((v) => {
        const sales = salesBy.get(v.id) ?? 0;
        const views = viewsBy.get(v.id) ?? 0;
        return (
          <div key={`${v.id}-${sales}`} className="live-card flex gap-3 rounded-xl border border-amber-500/50 bg-amber-950/30 p-3">
            {v.checkout_url ? (
              <a href={v.checkout_url} target="_blank" rel="noreferrer">
                <Qr text={v.checkout_url} />
              </a>
            ) : (
              <div className="grid h-[124px] w-[124px] place-items-center rounded bg-zinc-800 text-xs text-zinc-500">no link</div>
            )}
            <div className="flex min-w-0 flex-col gap-1">
              <div className="text-xs text-amber-400">gen {v.generation} · live</div>
              <div className="font-semibold leading-tight text-amber-100">{v.title}</div>
              <div className="text-2xl font-bold text-white">
                {fmtEur(v.price_cents)}
                <Label kind="cited" href={v.checkout_url} />
              </div>
              <div className="text-sm text-zinc-300">
                <span className="whitespace-nowrap">
                  {views} {views === 1 ? "view" : "views"}
                  <Label kind="measured" />
                </span>{" "}
                ·{" "}
                <span className="whitespace-nowrap text-emerald-300">
                  {sales} {sales === 1 ? "sale" : "sales"}
                  <Label kind="measured" />
                </span>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
