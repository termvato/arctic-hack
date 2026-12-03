"use client";
import { useState } from "react";
import { Button } from "./Button";

export function FounderInput({ onToast, onStarted, onBusy }: { onToast: (msg: string, kind: "error" | "ok") => void; onStarted: () => void; onBusy?: (busy: boolean) => void }) {
  const [text, setText] = useState("");
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim() && !url.trim()) return onToast("Type an idea or paste a product URL.", "error");
    setBusy(true);
    onBusy?.(true);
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
      onToast("New branch planted.", "ok");
      setText("");
      setUrl("");
      onStarted();
    } catch (err) {
      onToast(err instanceof Error ? err.message : String(err), "error");
    } finally {
      setBusy(false);
      onBusy?.(false);
    }
  };

  const field = "min-w-0 rounded-full border border-hairline bg-white px-5 py-2 text-base text-ink outline-none placeholder:text-ink-3 focus:border-ink-2";
  return (
    <form onSubmit={submit} className="flex min-w-0 flex-1 basis-full flex-wrap items-center gap-2 lg:basis-auto lg:flex-nowrap">
      <input id="idea" aria-label="Your idea" value={text} onChange={(e) => setText(e.target.value)} placeholder="An idea, in one sentence" className={`${field} flex-1 basis-full lg:basis-auto`} />
      <input aria-label="Product URL (optional)" value={url} onChange={(e) => setUrl(e.target.value)} type="url" placeholder="URL (optional)" className={`${field} flex-1 lg:w-56 lg:flex-none`} />
      <Button primary busy={busy}>
        {busy ? "Planting…" : "Start"}
      </Button>
    </form>
  );
}
