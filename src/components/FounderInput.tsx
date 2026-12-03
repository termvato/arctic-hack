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
    <form onSubmit={submit} className="flex flex-col gap-3">
      <label className="text-sm font-semibold uppercase tracking-wider text-zinc-400">Your idea</label>
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={4}
        placeholder="I'd pay for a simple way to track freelance invoices"
        className="resize-none rounded-lg border border-zinc-700 bg-zinc-900 p-3 text-base text-zinc-100 outline-none focus:border-emerald-500"
      />
      <input
        value={url}
        onChange={(e) => setUrl(e.target.value)}
        type="url"
        placeholder="Product URL (optional)"
        className="rounded-lg border border-zinc-700 bg-zinc-900 p-3 text-sm text-zinc-100 outline-none focus:border-emerald-500"
      />
      <button
        type="submit"
        disabled={busy}
        className="rounded-lg bg-emerald-500 px-4 py-3 text-lg font-bold text-black transition hover:bg-emerald-400 disabled:opacity-50"
      >
        {busy ? "Starting…" : "Start"}
      </button>
    </form>
  );
}
