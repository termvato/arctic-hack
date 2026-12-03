"use client";
import { useState } from "react";
import { Button } from "./Button";

export function FounderInput({ onToast, onStarted, onBusy }: { onToast: (msg: string, kind: "error" | "ok") => void; onStarted: (tree_id?: string) => void; onBusy?: (busy: boolean) => void }) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const v = text.trim();
    if (!v) return onToast("Type an idea, in one sentence (or paste a product URL).", "error");
    const isUrl = /^https?:\/\/\S+$/i.test(v);
    setBusy(true);
    onBusy?.(true);
    try {
      const res = await fetch("/api/trees", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(isUrl ? { url: v } : { text: v }),
      });
      if (!res.ok) {
        const body = await res.text().catch(() => "");
        throw new Error(`POST /api/trees failed: HTTP ${res.status}${body && body.length < 160 ? ` ${body}` : ""}`);
      }
      const { tree } = (await res.json().catch(() => ({}))) as { tree?: { id?: string } };
      setText("");
      onStarted(tree?.id);
    } catch (err) {
      onToast(err instanceof Error ? err.message : String(err), "error");
    } finally {
      setBusy(false);
      onBusy?.(false);
    }
  };

  return (
    <div className="flex min-w-0 flex-1 flex-col gap-1">
    <form data-tour="idea" onSubmit={submit} className="flex min-w-0 items-center gap-2 rounded-full border border-hairline bg-card py-1.5 pl-6 pr-1.5 focus-within:border-ink-3">
      <input id="idea" aria-label="Your idea" value={text} onChange={(e) => setText(e.target.value)} placeholder="What do you want to launch? (one sentence, or a product URL)" className="min-w-0 flex-1 bg-transparent text-lg text-ink outline-none placeholder:text-ink-3" />
      <Button primary busy={busy}>
        {busy ? "Planting…" : "Plant"}
      </Button>
    </form>
      <p className="truncate pl-6 text-sm text-ink-3">Primordial varies who it is for, the format, the wording and the price.</p>
    </div>
  );
}
