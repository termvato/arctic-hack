"use client";
import { useState } from "react";
import type { Twin } from "@/contracts";
import { Label } from "./Label";

/** Dense dot field, one dot per twin (market version): alive white, dead grey. A twin that dies in the latest
 * generation pops red and stays red until the next generation. */
export function TwinStrip({ twins, generation }: { twins: Twin[]; generation: number | undefined }) {
  const [hover, setHover] = useState<Twin | null>(null);
  // Flash only deaths that happen while the screen is watched: the generation on screen at mount is history.
  // (The dashboard mounts this per branch, once state has loaded.)
  const [mountGen] = useState(generation);
  const sorted = [...twins].sort((a, b) => Number(b.alive) - Number(a.alive) || (b.died_generation ?? 0) - (a.died_generation ?? 0) || a.id.localeCompare(b.id));
  const alive = twins.filter((t) => t.alive).length;
  const died = generation === undefined ? 0 : twins.filter((t) => !t.alive && t.died_generation === generation).length;
  return (
    <div className="flex min-w-0 flex-col gap-3">
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-base">
          Market twins <span className="ml-1 text-2xl font-semibold tabular-nums">{alive}</span>
          <span className="text-ink-3"> alive</span>
          <Label kind="modelled" />
          {died > 0 && <span className="pop ml-3 inline-block text-sm text-death">{died} died last generation</span>}
        </span>
        <span className="h-5 truncate text-sm text-ink-2">
          {hover ? (hover.alive ? `${hover.id} · alive · weight ${hover.weight.toFixed(4)}` : `${hover.id} · died gen ${hover.died_generation ?? "?"}`) : ""}
        </span>
      </div>
      <div className="flex max-h-[150px] flex-wrap content-start gap-[3px] overflow-hidden" onMouseLeave={() => setHover(null)}>
        {sorted.map((t, i) => {
          const fresh = !t.alive && generation !== undefined && generation !== mountGen && t.died_generation === generation;
          return (
            <div
              key={`${t.id}:${t.alive}`}
              tabIndex={0}
              onMouseEnter={() => setHover(t)}
              onFocus={() => setHover(t)}
              onBlur={() => setHover(null)}
              style={t.alive && i % 4 === 0 ? { animationDelay: `${(i * 613) % 5500}ms` } : undefined}
              title={t.alive ? `${t.id}: alive` : `${t.id}: died in generation ${t.died_generation ?? "?"}`}
              className={`h-2 w-2 rounded-full outline-none focus:ring-2 focus:ring-ink ${t.alive ? `border border-[var(--ink-3)] bg-card ${i % 4 === 0 ? "twinkle" : ""}` : fresh ? "twin-die bg-[var(--hairline)]" : "bg-[var(--hairline)]"}`}
            />
          );
        })}
      </div>
    </div>
  );
}
