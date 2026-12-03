// Robust parser for one simulated buyer's reply: {choice: variant_id|null, p_buy: 0..1, reason}.
// Handles code fences, <think> blocks, prose around the JSON, trailing commas, single quotes, "30%" and "null" strings.

export type Decision = { choice: string | null; p_buy: number; reason: string };

/** First balanced {...} block in `s`, respecting quoted strings. */
function firstObject(s: string): string | null {
  const start = s.indexOf("{");
  if (start < 0) return null;
  let depth = 0;
  let quote: string | null = null;
  for (let i = start; i < s.length; i++) {
    const c = s[i];
    if (quote) {
      if (c === "\\") i++;
      else if (c === quote) quote = null;
      continue;
    }
    if (c === '"') quote = c;
    else if (c === "{") depth++;
    else if (c === "}" && --depth === 0) return s.slice(start, i + 1);
  }
  return s.slice(start); // unterminated: let the repair/regex steps try
}

function tryJson(s: string): Record<string, unknown> | null {
  try {
    const v = JSON.parse(s);
    return v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

function repair(s: string): string {
  return s
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/,\s*([}\]])/g, "$1") // trailing commas
    .replace(/([{,]\s*)'([^'\n]*?)'\s*:/g, '$1"$2":') // 'key':
    .replace(/:\s*'([^'\n]*?)'(\s*[,}])/g, ': "$1"$2') // : 'value'
    .replace(/([{,]\s*)([A-Za-z_][A-Za-z0-9_]*)\s*:/g, '$1"$2":'); // unquoted keys
}

/** Last resort: pull the three fields out with regexes. */
function byRegex(s: string): Record<string, unknown> | null {
  const choice = s.match(/["']?choice["']?\s*[:=]\s*(?:"([^"]*)"|'([^']*)'|(null|none|[A-Za-z0-9_.:-]+))/i);
  if (!choice) return null;
  const p = s.match(/["']?p_buy["']?\s*[:=]\s*["']?([0-9]*\.?[0-9]+)\s*(%?)/i);
  const reason = s.match(/["']?reason["']?\s*[:=]\s*(?:"((?:[^"\\]|\\.)*)"|'([^']*)')/i);
  return {
    choice: choice[1] ?? choice[2] ?? choice[3],
    p_buy: p ? p[1] + p[2] : undefined,
    reason: reason ? (reason[1] ?? reason[2]) : "",
  };
}

function toProb(x: unknown): number | null {
  let n: number;
  if (typeof x === "number") n = x;
  else if (typeof x === "string") {
    const pct = x.trim().endsWith("%");
    n = parseFloat(x);
    if (pct) n /= 100;
  } else return null;
  if (!Number.isFinite(n) || n < 0) return null;
  if (n > 1 && n <= 100) n /= 100; // "p_buy": 30 means 30%
  return Math.min(1, n);
}

function matchChoice(raw: unknown, feedIds: string[]): string | null | undefined {
  if (raw === null || raw === undefined || raw === false) return null;
  const s = String(raw).trim().replace(/^\[?\s*(id:\s*)?/i, "").replace(/\s*\]?$/, "").trim();
  if (!s || /^(null|none|nothing|no|n\/a|walk[ _-]?away|-)$/i.test(s)) return null;
  const exact = feedIds.find((id) => id === s);
  if (exact) return exact;
  const ci = feedIds.find((id) => id.toLowerCase() === s.toLowerCase());
  if (ci) return ci;
  const inside = feedIds.filter((id) => s.includes(id)).sort((a, b) => b.length - a.length)[0];
  return inside ?? undefined; // undefined = unknown id, treat as a bad reply
}

/** Parse a buyer reply. Returns null if it cannot be read (caller retries once, then skips). */
export function parseDecision(text: string, feedIds: string[]): Decision | null {
  const cleaned = text.replace(/<think>[\s\S]*?(<\/think>|$)/gi, "").trim();
  const fence = cleaned.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const body = fence ? fence[1] : cleaned;
  const obj = firstObject(body);
  const parsed = (obj && (tryJson(obj) ?? tryJson(repair(obj)))) || byRegex(body);
  if (!parsed) return null;

  const choice = matchChoice(parsed.choice, feedIds);
  if (choice === undefined) return null;
  const reason = typeof parsed.reason === "string" ? parsed.reason.trim().slice(0, 240) : "";
  if (choice === null) return { choice: null, p_buy: 0, reason };
  const p = toProb(parsed.p_buy);
  if (p === null) return null;
  return { choice, p_buy: p, reason };
}
