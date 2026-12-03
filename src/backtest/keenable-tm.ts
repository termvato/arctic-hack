// Keenable Time Machine client for the backtest (raw HTTP, cached in data/cache/).
//
// What we confirmed with test calls on 3 Dec 2026 (our key has Time Machine enabled; docs:
// https://docs.keenable.ai/api-reference/time-machine.md):
// - POST /v1/time-machine/search {query, as_of, max_results<=50, snippet_max_length>=180, published_after?, include_domains? (1)}
//   -> {query, as_of, results:[{title, url, snippet, published_at?, acquired_at}], usage}. Every acquired_at <= as_of.
//   Example: "Mac clipboard manager recommendation" as of 2026-08-08 returned 5 pages acquired 31 May - 7 Aug 2026.
// - POST /v1/time-machine/fetch {urls (1-10, no repeats), as_of, content:{max_chars}} -> {as_of, results:[{url, status,
//   acquired_at?, published_at?, title?, content?, truncated?, error?:{code}}], usage}. status: ok | not_captured
//   (error.code version_not_found) | no_content | failed. Billed per page looked up, not_captured included.
//   Example: tucket.app as of 2026-08-08 -> not_captured; a competitor guide -> ok, acquired 2026-07-24.
// - POST /v1/time-machine/versions {url, from, to, collapse?, limit?} -> {url, versions:[{acquired_at}], has_more,
//   next_cursor}. Free. mailcheap.ai has daily captures in late Nov 2026.
// - All times are RFC 3339 with a zone ("2026-08-08T00:00:00Z"); a date alone or a future time is a 400.
// - Ordinary POST /v1/search {query, max_results, snippet_max_length} (no time cutoff) -> {query, mode, results:[{title,
//   url, description, snippet, published_at?, acquired_at?}], usage}. It happily returns post-launch revenue pages
//   (e.g. "Tucket revenue" -> trustmrr.com, acquired 2026-11-14): that is the leaky baseline.
// - Cost: search.time_machine and fetch.time_machine are $4 per 1,000; /v1/search pro is billed as its own SKU.
// - Header X-API-Key from KEENABLE_API_KEY. 20 req/s Time Machine limit. On 402 stop; on 429 wait Retry-After.
import { cached } from "./cache";

const BASE = "https://api.keenable.ai";

export type TmHit = { title: string; url: string; snippet?: string; published_at?: string; acquired_at?: string };
export type TmPage = {
  url: string;
  status: "ok" | "not_captured" | "no_content" | "failed";
  acquired_at?: string;
  published_at?: string;
  title?: string;
  content?: string;
  error?: { code: string };
};

/** Network calls actually made (cache hits excluded), and their list price in USD. */
export const keenableCalls = { tm_search: 0, tm_fetch_pages: 0, live_search: 0, usd: 0 };

async function post<T>(p: string, body: unknown): Promise<T> {
  const key = process.env.KEENABLE_API_KEY;
  if (!key) throw new Error("KEENABLE_API_KEY is not set");
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(BASE + p, {
      method: "POST",
      headers: { "content-type": "application/json", "x-api-key": key },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(60_000),
    });
    const text = await res.text();
    if (res.ok) {
      const json = JSON.parse(text) as T & { usage?: { total?: { amount?: number } } };
      keenableCalls.usd += json.usage?.total?.amount ?? 0;
      return json;
    }
    const retryable = res.status === 429 || res.status >= 500;
    if (!retryable || attempt >= 3) throw new Error(`Keenable ${p} ${res.status}: ${text.slice(0, 200)}`);
    const wait = Number(res.headers.get("retry-after") ?? 2 ** attempt);
    await new Promise((r) => setTimeout(r, wait * 1000));
  }
}

/** Time Machine search as of `as_of`. */
export function tmSearch(query: string, as_of: string, max_results = 8): Promise<TmHit[]> {
  return cached("tm-search", { query, as_of, max_results }, async () => {
    keenableCalls.tm_search++;
    const r = await post<{ results?: TmHit[] }>("/v1/time-machine/search", { query, as_of, max_results, snippet_max_length: 300 });
    return r.results ?? [];
  });
}

/** Time Machine fetch of up to 10 pages as of `as_of`. */
export function tmFetch(urls: string[], as_of: string, max_chars = 1500): Promise<TmPage[]> {
  return cached("tm-fetch", { urls, as_of, max_chars }, async () => {
    keenableCalls.tm_fetch_pages += urls.length;
    const r = await post<{ results?: TmPage[] }>("/v1/time-machine/fetch", { urls: urls.slice(0, 10), as_of, content: { max_chars } });
    return r.results ?? [];
  });
}

/** Ordinary search, index as it stands today (no time cutoff): the leaky baseline. */
export function liveSearch(query: string, max_results = 8): Promise<TmHit[]> {
  return cached("live-search", { query, max_results }, async () => {
    keenableCalls.live_search++;
    const r = await post<{ results?: TmHit[] }>("/v1/search", { query, max_results, snippet_max_length: 300 });
    return r.results ?? [];
  });
}
