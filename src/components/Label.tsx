export type Kind = "measured" | "modelled" | "cited" | "set";

/** Tiny provenance tag shown next to every number on screen. `set` = a number we chose (our own price). */
export function Label({ kind, href }: { kind: Kind; href?: string | null }) {
  const cls = "ml-1 align-super text-[0.55em] font-medium uppercase tracking-wider text-ink-3";
  return href ? (
    <a href={href} target="_blank" rel="noreferrer" className={`${cls} underline`}>
      {kind}
    </a>
  ) : (
    <span className={cls}>{kind}</span>
  );
}

export const fmtEur = (cents: number) => `€${(cents / 100).toFixed(cents % 100 ? 2 : 0)}`;
export const fmtPct = (p: number) => `${(p * 100).toFixed(1)}%`;
