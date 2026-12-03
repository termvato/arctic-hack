"use client";
import { useState } from "react";
import type { Twin } from "@/contracts";
import { Label } from "./Label";

/** One square per twin (market version) in the ensemble: alive bright, dead dim. */
export function TwinStrip({ twins }: { twins: Twin[] }) {
  const [hover, setHover] = useState<Twin | null>(null);
  const sorted = [...twins].sort((a, b) => Number(b.alive) - Number(a.alive) || (b.died_generation ?? 0) - (a.died_generation ?? 0) || a.id.localeCompare(b.id));
  const alive = twins.filter((t) => t.alive).length;
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-baseline justify-between text-sm">
        <span className="text-zinc-300">
          Twins: {alive} / {twins.length} alive<Label kind="modelled" />
        </span>
        <span className="h-5 font-mono text-xs text-zinc-400">
          {hover
            ? hover.alive
              ? `${hover.id}: alive, weight ${hover.weight.toFixed(3)}`
              : `${hover.id}: died in generation ${hover.died_generation ?? "?"}`
            : "hover or tab to a square"}
        </span>
      </div>
      <div className="flex flex-wrap gap-1" onMouseLeave={() => setHover(null)}>
        {sorted.map((t) => (
          <div
            key={t.id}
            tabIndex={0}
            onMouseEnter={() => setHover(t)}
            onFocus={() => setHover(t)}
            onBlur={() => setHover(null)}
            title={t.alive ? `${t.id}: alive` : `${t.id}: died in generation ${t.died_generation ?? "?"}`}
            className={`twin-square h-4 w-4 rounded-sm outline-none focus:ring-2 focus:ring-white ${t.alive ? "bg-sky-400 shadow-[0_0_6px_#38bdf8]" : "bg-zinc-700/60"}`}
          />
        ))}
      </div>
    </div>
  );
}
