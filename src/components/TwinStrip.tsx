"use client";
import { useState } from "react";
import type { Twin } from "@/contracts";
import { Label } from "./Label";

/** One dot per twin (market version): alive white, dead grey; the ones that died in the latest generation are red. */
export function TwinStrip({ twins, generation }: { twins: Twin[]; generation: number | undefined }) {
  const [hover, setHover] = useState<Twin | null>(null);
  const sorted = [...twins].sort((a, b) => Number(b.alive) - Number(a.alive) || (b.died_generation ?? 0) - (a.died_generation ?? 0) || a.id.localeCompare(b.id));
  const alive = twins.filter((t) => t.alive).length;
  return (
    <div className="flex min-w-0 flex-col gap-3">
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-base">
          Twins <span className="text-2xl font-semibold">{alive}</span>
          <span className="text-ink-3"> / {twins.length}</span>
          <Label kind="modelled" />
        </span>
        <span className="h-5 truncate text-sm text-ink-2">
          {hover ? (hover.alive ? `${hover.id} · alive · weight ${hover.weight.toFixed(3)}` : `${hover.id} · died gen ${hover.died_generation ?? "?"}`) : ""}
        </span>
      </div>
      <div className="flex flex-wrap gap-1.5" onMouseLeave={() => setHover(null)}>
        {sorted.map((t) => (
          <div
            key={t.id}
            tabIndex={0}
            onMouseEnter={() => setHover(t)}
            onFocus={() => setHover(t)}
            onBlur={() => setHover(null)}
            title={t.alive ? `${t.id}: alive` : `${t.id}: died in generation ${t.died_generation ?? "?"}`}
            className={`h-3.5 w-3.5 rounded-full outline-none transition-colors duration-700 focus:ring-2 focus:ring-ink ${t.alive ? "border border-ink-3 bg-white" : generation !== undefined && t.died_generation === generation ? "bg-death" : "bg-[#d2d2d7]"}`}
          />
        ))}
      </div>
    </div>
  );
}
