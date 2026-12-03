export function Button({ onClick, busy, primary, children, title }: { onClick?: () => void; busy?: boolean; primary?: boolean; children: React.ReactNode; title?: string }) {
  return (
    <button
      type={onClick ? "button" : "submit"}
      onClick={onClick}
      disabled={busy}
      title={title}
      className={`shrink-0 rounded-full px-5 py-2 text-base font-medium transition disabled:opacity-40 ${primary ? "bg-ink text-white hover:bg-black" : "border border-hairline bg-white text-ink hover:border-ink-3"}`}
    >
      {children}
    </button>
  );
}
