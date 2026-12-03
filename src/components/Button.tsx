export function Button({ onClick, busy, primary, children, title }: { onClick?: () => void; busy?: boolean; primary?: boolean; children: React.ReactNode; title?: string }) {
  return (
    <button
      type={onClick ? "button" : "submit"}
      onClick={onClick}
      disabled={busy}
      title={title}
      className={`press shrink-0 rounded-full px-5 py-2 text-base font-medium disabled:opacity-40 ${primary ? "btn-sheen bg-ink text-ground hover:bg-white" : "border border-hairline bg-card-2 text-ink hover:border-ink-3"}`}
    >
      {children}
    </button>
  );
}
