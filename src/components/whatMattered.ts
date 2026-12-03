// Which of a launch version's four parameters (audience, format, wording, price) moved the buy rate, from the idea's
// stored versions, visits and test-mode orders. Pure, so it is unit tested. Versions differ in more than one way and
// winners get more visits, so per-value rates are indications; only the one-axis parent -> child pairs are like-for-like.
import type { BuyerType, Twin, Variant } from "@/contracts";
import { fmtEur } from "./Label";
import { aliveTwins, fitTerms, predictAt } from "./twinCurve";

export const PARAMS = ["audience", "format", "wording", "price"] as const;
export type Param = (typeof PARAMS)[number];
export const PARAM_LABEL: Record<Param, string> = { audience: "Audience", format: "Format", wording: "Wording", price: "Price" };
/** One theme colour per parameter, used for its tag everywhere. */
export const PARAM_COLOR: Record<Param, string> = { audience: "var(--accent)", format: "var(--sale)", wording: "var(--ink)", price: "var(--ink-2)" };
/** Below this many visits a value is shown greyed ("few visits") and left out of the spread. */
export const MIN_VISITS = 5;
/** At most this many price bands; prices are grouped into bands of roughly equal size. */
const PRICE_BANDS = 4;

/** Optional fields a version may carry when the engine records explicit levels (absent on stored trees). */
type Levels = Partial<Record<"audience" | "format" | "pitch" | "price" | "angle", string | null>>;
type WithLevels = Variant & { levels?: Levels | null; changed_axes?: string[] | null; angle?: string | null };

const LEVEL_KEY: Record<Param, keyof Levels> = { audience: "audience", format: "format", wording: "pitch", price: "price" };
const ENGINE_AXIS: Record<string, Param> = { audience: "audience", product_type: "format", format: "format", offer: "format", pitch: "wording", wording: "wording", angle: "wording", price: "price" };

const norm = (s: string) => s.trim().toLowerCase();
export const truncate = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1).trimEnd() + "…" : s);

/** The pitch's angle, when the engine stored one. */
export function angleOf(v: Variant): string | null {
  const w = v as WithLevels;
  return w.levels?.angle ?? w.angle ?? null;
}

/** Which parameters a child changed vs its parent: the recorded axes, else the mutation text, else a field diff. */
export function changedParams(child: Variant, parent?: Variant): Param[] {
  const rec = (child as WithLevels).changed_axes;
  if (rec?.length) return [...new Set(rec.map((a) => ENGINE_AXIS[a]).filter((a): a is Param => !!a))];
  const m = child.mutation?.trim().toLowerCase() ?? "";
  const head = /^[a-z_]+/.exec(m)?.[0];
  if (head && ENGINE_AXIS[head]) return [ENGINE_AXIS[head]];
  if (!parent) return [];
  const out: Param[] = [];
  if (norm(child.audience) !== norm(parent.audience)) out.push("audience");
  if (child.product_type !== parent.product_type) out.push("format");
  if (child.price_cents !== parent.price_cents) out.push("price");
  // A changed audience or format usually rewrites the pitch too; count wording only when nothing else changed.
  if (!out.length && child.pitch.trim() !== parent.pitch.trim()) out.push("wording");
  return out;
}

export type Cell = { key: string; label: string; full: string; visits: number; buys: number; rate: number | null; few: boolean; versions: number };
export type Row = {
  param: Param;
  cells: Cell[]; // the values tried, best buy rate first; few-visit values last
  best: Cell | null; // best and worst among values with at least MIN_VISITS visits
  worst: Cell | null;
  spread: number | null; // best.rate - worst.rate, null with fewer than two well-visited values
  wordingBy: "angle" | "pitch" | null;
};
export type OneAxis = { param: Param; improved: number; n: number };
export type Mattered = { rows: Row[]; ranked: Param[]; oneAxis: OneAxis[]; visits: number; buys: number };

type Obs = { v: Variant; n: number; k: number };

function priceBands(obs: Obs[]): (v: Variant) => { key: string; label: string } {
  const prices = [...new Set(obs.map((o) => o.v.price_cents))].sort((a, b) => a - b);
  if (prices.length <= PRICE_BANDS) return (v) => ({ key: String(v.price_cents), label: fmtEur(v.price_cents) });
  const size = Math.ceil(prices.length / PRICE_BANDS);
  const bands = Array.from({ length: Math.ceil(prices.length / size) }, (_, i) => prices.slice(i * size, (i + 1) * size));
  return (v) => {
    const b = bands.find((x) => v.price_cents <= x[x.length - 1]) ?? bands[bands.length - 1];
    const label = b[0] === b[b.length - 1] ? fmtEur(b[0]) : `${fmtEur(b[0])}–${fmtEur(b[b.length - 1])}`;
    return { key: label, label };
  };
}

function rowFor(param: Param, obs: Obs[]): Row {
  let wordingBy: Row["wordingBy"] = null;
  let keyOf: (v: Variant) => { key: string; label: string; full: string };
  if (param === "audience") keyOf = (v) => ({ key: norm(v.audience), label: v.audience, full: v.audience });
  else if (param === "format") keyOf = (v) => ({ key: v.product_type, label: v.product_type, full: v.product_type });
  else if (param === "price") {
    const band = priceBands(obs);
    keyOf = (v) => ({ ...band(v), full: band(v).label });
  } else {
    wordingBy = obs.some((o) => angleOf(o.v)) ? "angle" : "pitch";
    keyOf = wordingBy === "angle"
      ? (v) => { const a = angleOf(v) ?? "no angle"; return { key: norm(a), label: a, full: a }; }
      : (v) => ({ key: v.pitch.trim(), label: truncate(v.pitch.trim(), 60), full: v.pitch.trim() });
  }
  // Recorded level ids, when every visited version has one, group values exactly as the engine bred them.
  const lv = LEVEL_KEY[param];
  const levelOf = (v: Variant) => (v as WithLevels).levels?.[lv] ?? null;
  const byLevel = obs.length > 0 && obs.every((o) => levelOf(o.v));
  const m = new Map<string, Cell>();
  for (const o of obs) {
    const k = keyOf(o.v);
    const key = byLevel ? `level:${levelOf(o.v)}` : k.key;
    const { label, full } = byLevel && param === "price" ? { label: fmtEur(o.v.price_cents), full: fmtEur(o.v.price_cents) } : k;
    const c = m.get(key) ?? { key, label, full, visits: 0, buys: 0, rate: null, few: true, versions: 0 };
    c.visits += o.n;
    c.buys += o.k;
    c.versions++;
    if (byLevel && param === "price" && !c.label.includes(label)) c.label = c.full = `${c.label}, ${label}`;
    m.set(key, c);
  }
  const cells = [...m.values()].map((c) => ({ ...c, rate: c.visits ? c.buys / c.visits : null, few: c.visits < MIN_VISITS }));
  cells.sort((a, b) => Number(a.few) - Number(b.few) || (b.rate ?? -1) - (a.rate ?? -1) || b.visits - a.visits || a.label.localeCompare(b.label));
  const ok = cells.filter((c) => !c.few);
  const best = ok.length >= 2 ? ok[0] : null, worst = ok.length >= 2 ? ok[ok.length - 1] : null;
  return { param, cells, best, worst, spread: best && worst ? best.rate! - worst.rate! : null, wordingBy };
}

/** Everything the What mattered tile shows, for one idea's versions. */
export function whatMattered(variants: Variant[], salesBy: Map<string, number>, viewsBy: Map<string, number>): Mattered {
  const obsOf = (v: Variant): Obs => { const n = viewsBy.get(v.id) ?? 0; return { v, n, k: Math.min(salesBy.get(v.id) ?? 0, n) }; };
  const obs = variants.map(obsOf).filter((o) => o.n > 0);
  const rows = PARAMS.map((p) => rowFor(p, obs));
  const ranked = rows.filter((r) => r.spread != null).sort((a, b) => b.spread! - a.spread! || PARAMS.indexOf(a.param) - PARAMS.indexOf(b.param)).map((r) => r.param);
  const byId = new Map(variants.map((v) => [v.id, v]));
  const one = new Map<Param, OneAxis>(PARAMS.map((p) => [p, { param: p, improved: 0, n: 0 }]));
  for (const c of variants) {
    const p = c.parent_id ? byId.get(c.parent_id) : undefined;
    if (!p) continue;
    const ch = changedParams(c, p);
    if (ch.length !== 1) continue;
    const a = obsOf(c), b = obsOf(p);
    if (a.n < MIN_VISITS || b.n < MIN_VISITS) continue;
    const s = one.get(ch[0])!;
    s.n++;
    if (a.k / a.n > b.k / b.n) s.improved++;
  }
  return { rows, ranked, oneAxis: [...one.values()], visits: obs.reduce((x, o) => x + o.n, 0), buys: obs.reduce((x, o) => x + o.k, 0) };
}

const ORD = ["first", "second", "third", "fourth"];
/** "Biggest lever so far: audience. Price came third." */
export function leverLine(ranked: Param[]): string {
  if (!ranked.length) return `Not enough visits yet: each parameter needs two values with at least ${MIN_VISITS} visits.`;
  const lead = `Biggest lever so far: ${ranked[0]}.`;
  const pi = ranked.indexOf("price");
  if (pi > 0) return `${lead} Price came ${ORD[pi]}.`;
  if (pi === 0 && ranked.length > 1) return `${lead} ${PARAM_LABEL[ranked[1]]} came second.`;
  return ranked.length > 1 ? `${lead} Then ${ranked.slice(1).join(", ")}.` : lead;
}

export const pct = (p: number) => `${Math.round(p * 100)}%`;
/** "Audience moved the buy rate from 12% (n=17) to 41% (n=22)". */
export function headline(r: Row): string {
  if (!r.best || !r.worst) {
    const n = r.cells.length;
    return n <= 1 ? `${PARAM_LABEL[r.param]}: one value tried so far` : `${PARAM_LABEL[r.param]}: ${n} values tried, too few visits to compare`;
  }
  return `${PARAM_LABEL[r.param]} moved the buy rate from ${pct(r.worst.rate!)} (n=${r.worst.visits}) to ${pct(r.best.rate!)} (n=${r.best.visits})`;
}

/** The compact version label used on chips and rows: audience · format · price. */
export function versionLabel(v: Pick<Variant, "audience" | "product_type" | "price_cents">): string {
  return `${v.audience} · ${v.product_type} · ${fmtEur(v.price_cents)}`;
}
/** Hover text: the label, the wording verbatim, and the title. */
export function versionTitle(v: Variant): string {
  return `${v.title}\nFor: ${v.audience}\nFormat: ${v.product_type}\nWording: ${v.pitch}${angleOf(v) ? ` (angle: ${angleOf(v)})` : ""}\nPrice: ${fmtEur(v.price_cents)}${v.mutation ? `\nchanged: ${v.mutation}` : ""}`;
}

export type TwinBar = { key: string; label: string; visits: number; buys: number; observed: number; predicted: number | null };
/** The market twin's predicted buy rate per audience or per format against the observed one, over the same visited
 *  versions (each predicted with its own text and price). `modelled` is false when the twins carry no parameter for
 *  that axis (format: aff_<type>; audience: fit), so the view must show observed rates only. */
export function twinByParam(param: "audience" | "format", variants: Variant[], salesBy: Map<string, number>, viewsBy: Map<string, number>, twins: Twin[], bts: BuyerType[]): { bars: TwinBar[]; modelled: boolean } {
  const alive = aliveTwins(twins);
  const modelled = alive.length > 0 && bts.length > 0 && alive.some(({ t }) => Object.keys(t.params).some((k) => (param === "format" ? k.startsWith("aff_") : k === "fit")));
  const m = new Map<string, TwinBar & { exp: number }>();
  for (const v of variants) {
    const n = viewsBy.get(v.id) ?? 0;
    if (!n) continue;
    const k = Math.min(salesBy.get(v.id) ?? 0, n);
    const label = param === "audience" ? v.audience : v.product_type;
    const key = norm(label);
    const b = m.get(key) ?? { key, label, visits: 0, buys: 0, observed: 0, predicted: null, exp: 0 };
    b.visits += n;
    b.buys += k;
    if (modelled) { const tm = fitTerms(v, bts); b.exp += n * alive.reduce((a, { t, w }) => a + w * predictAt(t.params, v.product_type, v.price_cents, tm), 0); }
    m.set(key, b);
  }
  const bars = [...m.values()].map(({ exp, ...b }) => ({ ...b, observed: b.buys / b.visits, predicted: modelled ? exp / b.visits : null }));
  return { bars: bars.sort((a, b) => b.visits - a.visits || a.label.localeCompare(b.label)), modelled };
}
