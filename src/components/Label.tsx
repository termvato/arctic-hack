export type Kind = "measured" | "modelled" | "cited";

const STYLE: Record<Kind, string> = {
  measured: "text-emerald-300 border-emerald-400/40",
  modelled: "text-sky-300 border-sky-400/40",
  cited: "text-violet-300 border-violet-400/40",
};

/** Small provenance tag shown next to every number on screen. */
export function Label({ kind, href }: { kind: Kind; href?: string | null }) {
  const cls = `ml-1 inline-block rounded border px-1 align-middle text-[0.6em] font-medium uppercase leading-tight tracking-wide ${STYLE[kind]}`;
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
