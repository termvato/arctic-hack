"use client";
import { useState } from "react";

export function FounderInput({ onToast, onStarted }: { onToast: (msg: string, kind: "error" | "ok") => void; onStarted: () => void }) {
  const [text, setText] = useState("");
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim() && !url.trim()) return onToast("Type an idea or paste a product URL.", "error");
    setBusy(true);
    try {
      const res = await fetch("/api/trees", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ text: text.trim(), url: url.trim() || undefined }),
      });
      if (!res.ok) {
        const body = await res.text().catch(() => "");
        throw new Error(`POST /api/trees failed: HTTP ${res.status}${body && body.length < 160 ? ` ${body}` : ""}`);
      }
      onToast("Tree started. Watch it grow.", "ok");
      setText("");
      setUrl("");
      onStarted();
    } catch (err) {
      onToast(err instanceof Error ? err.message : String(err), "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="flex min-w-0 flex-1 basis-full flex-wrap items-center gap-2 lg:basis-auto lg:flex-nowrap">
      <label htmlFor="idea" className="shrink-0 text-sm font-semibold uppercase tracking-wider text-zinc-400">
        Your idea
      </label>
      <input
        id="idea"
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="I'd pay for a simple way to track freelance invoices"
        className="min-w-0 flex-1 basis-full rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-base lg:basis-auto text-zinc-100 outline-none focus:border-emerald-500"
      />
      <input
        value={url}
        onChange={(e) => setUrl(e.target.value)}
        type="url"
        placeholder="Product URL (optional)"
        className="min-w-0 flex-1 rounded-lg lg:w-56 lg:flex-none border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm text-zinc-100 outline-none focus:border-emerald-500"
      />
      <button
        type="submit"
        disabled={busy}
        className="rounded-lg bg-emerald-500 px-5 py-2 text-base font-bold text-black transition hover:bg-emerald-400 disabled:opacity-50"
      >
        {busy ? "Starting…" : "Start"}
      </button>
    </form>
  );
}
