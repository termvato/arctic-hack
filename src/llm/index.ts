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
