// The one LLM client. Every lane calls through here: model ids, concurrency cap, call log.
import fs from "node:fs";
import Anthropic from "@anthropic-ai/sdk";

export const MODELS = { fast: "claude-haiku-5-5", smart: "claude-sonnet-5-5" } as const;
const MAX_CONCURRENT = Number(process.env.LLM_CONCURRENCY ?? 8);

let active = 0;
const queue: (() => void)[] = [];
async function slot<T>(fn: () => Promise<T>): Promise<T> {
  if (active >= MAX_CONCURRENT) await new Promise<void>((r) => queue.push(r));
  active++;
  try {
    return await fn();
  } finally {
    active--;
    queue.shift()?.();
  }
}

let client: Anthropic | null = null;
function anthropic() {
  client ??= new Anthropic(); // reads ANTHROPIC_API_KEY
  return client;
}

export const callLog: { at: string; model: string; in: number; out: number; ms: number; tag: string }[] = [];

/** Plain text completion. `system` is cached (put the big shared context there). */
export async function complete(opts: {
  prompt: string;
  system?: string;
  model?: keyof typeof MODELS;
  maxTokens?: number;
  tag?: string;
}): Promise<string> {
  return slot(async () => {
    const t0 = Date.now();
    const model = MODELS[opts.model ?? "fast"];
    const res = await anthropic().messages.create({
      model,
      max_tokens: opts.maxTokens ?? 1024,
      system: opts.system ? [{ type: "text", text: opts.system, cache_control: { type: "ephemeral" } }] : undefined,
      messages: [{ role: "user", content: opts.prompt }],
    });
    const row = { at: new Date().toISOString(), model, in: res.usage.input_tokens, out: res.usage.output_tokens, ms: Date.now() - t0, tag: opts.tag ?? "" };
    callLog.push(row);
    try {
      fs.mkdirSync("data", { recursive: true });
      fs.appendFileSync("data/llm_usage.jsonl", JSON.stringify(row) + "\n"); // persistent token log: scripts/usage.mts sums it
    } catch {}
    return res.content.map((b) => (b.type === "text" ? b.text : "")).join("");
  });
}

/** Ask for JSON and parse it (strips ``` fences). Validate the result with a zod schema at the call site. */
export async function completeJson<T = unknown>(opts: Parameters<typeof complete>[0]): Promise<T> {
  const text = await complete({ ...opts, prompt: opts.prompt + "\n\nReply with JSON only, no prose." });
  const m = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  return JSON.parse((m ? m[1] : text).trim()) as T;
}

// ---- other engines (Verda hosted, OpenAI-compatible), so buyers are not all one model ----

/** Buyer engines. "claude" goes through the Anthropic client above; the others through Verda's OpenAI-compatible API. */
export const ENGINES = {
  claude: { via: "anthropic", model: MODELS.fast },
  deepseek: { via: "verda", model: "deepseek-4-1-flash-1017" },
  kimi: { via: "verda", model: "kimi-k3-1-pro" },
  glm: { via: "verda", model: "glm-5-4" }, // reasoning model: needs a large max_tokens or the answer is empty
} as const;
export type Engine = keyof typeof ENGINES;

/** Engines usable right now: Claude always; Verda ones only with VERDA_API_KEY. */
export function availableEngines(): Engine[] {
  return (Object.keys(ENGINES) as Engine[]).filter((e) => ENGINES[e].via === "anthropic" || !!process.env.VERDA_API_KEY);
}

async function verdaComplete(model: string, system: string | undefined, prompt: string, maxTokens: number, tag: string): Promise<string> {
  return slot(async () => {
    const t0 = Date.now();
    const base = (process.env.VERDA_BASE_URL ?? "https://inference.verda.com/v1").replace(/\/+$/, "");
    const res = await fetch(`${base}/chat/completions`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${process.env.VERDA_API_KEY}` },
      body: JSON.stringify({ model, messages: [...(system ? [{ role: "system", content: system }] : []), { role: "user", content: prompt }], max_tokens: maxTokens, temperature: 0.7 }),
      signal: AbortSignal.timeout(90_000),
    });
    if (!res.ok) throw new Error(`verda ${model} ${res.status}`); // never echo the request (it carries the key)
    const j = (await res.json()) as { choices?: { message?: { content?: string | null } }[]; usage?: { prompt_tokens?: number; completion_tokens?: number } };
    const row = { at: new Date().toISOString(), model, in: j.usage?.prompt_tokens ?? 0, out: j.usage?.completion_tokens ?? 0, ms: Date.now() - t0, tag };
    callLog.push(row);
    try {
      fs.appendFileSync("data/llm_usage.jsonl", JSON.stringify(row) + "\n");
    } catch {}
    return j.choices?.[0]?.message?.content ?? "";
  });
}

/** JSON completion on a chosen engine (same parsing as completeJson). */
export async function completeJsonOn<T = unknown>(engine: Engine, opts: Parameters<typeof complete>[0]): Promise<T> {
  const e = ENGINES[engine];
  if (e.via === "anthropic") return completeJson<T>({ ...opts, model: "fast" });
  const text = await verdaComplete(e.model, opts.system, opts.prompt + "\n\nReply with JSON only, no prose.", engine === "glm" ? 4000 : (opts.maxTokens ?? 600), opts.tag ?? "");
  const m = text.match(/```(?:json)?\s*([\s\S]*?)```/) ?? text.match(/(\{[\s\S]*\})/);
  return JSON.parse((m ? m[1] : text).trim()) as T;
}
