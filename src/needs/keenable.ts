// Minimal Keenable client over raw HTTP (no SDK, no new package). Live mode only.
// With KEENABLE_API_KEY it uses /v1/search and /v1/fetch; without, the keyless /public paths.

const BASE = "https://api.keenable.ai";
const APP = "primordial-hack";

export type SearchHit = { title: string; url: string; snippet?: string; published_at?: string };
export type FetchedPage = { url: string; title?: string; content?: string; error?: { code: string } };

async function post<T>(path: string, body: unknown): Promise<T> {
  const key = process.env.KEENABLE_API_KEY;
  const headers: Record<string, string> = { "content-type": "application/json" };
  if (key) headers["x-api-key"] = key;
  else headers["x-keenable-title"] = APP;
  const res = await fetch(BASE + (key ? path : `${path}/public`), {
    method: "POST",
    headers,
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(30_000),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`Keenable ${path} ${res.status}: ${text.slice(0, 200)}`);
  return JSON.parse(text) as T;
}

export async function search(query: string, opts: { published_after?: "1d" | "7d"; max_results?: number } = {}): Promise<SearchHit[]> {
  const r = await post<{ results?: SearchHit[] }>("/v1/search", {
    query,
    max_results: opts.max_results ?? 8,
    snippet_max_length: 400,
    ...(opts.published_after ? { published_after: opts.published_after } : {}),
  });
  return r.results ?? [];
}

/** Fetch pages; with a prompt, content is an answer written from the page. Failed pages are dropped. */
export async function fetchPages(urls: string[], prompt?: string): Promise<FetchedPage[]> {
  if (!urls.length) return [];
  const r = await post<{ results?: FetchedPage[] }>("/v1/fetch", { urls: urls.slice(0, 10), ...(prompt ? { content: { prompt } } : {}) });
  return (r.results ?? []).filter((p) => !p.error && p.content);
}
