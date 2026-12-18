export function Ring({ pct, size = 64 }: { pct: number; size?: number }) {
  const r = 26;
  const c = 2 * Math.PI * r;
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" className="shrink-0 -rotate-90" aria-hidden>
      <circle cx="32" cy="32" r={r} fill="none" stroke="rgb(255 255 255 / 0.14)" strokeWidth="7" />
      <circle cx="32" cy="32" r={r} fill="none" stroke="var(--color-gold-400)" strokeWidth="7" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - pct / 100)} />
    </svg>
  );
}

export function SplitBar({ className = "" }: { className?: string }) {
  const parts = [
    { name: "Amani", pct: 40, cls: "bg-navy-900" },
    { name: "Zawadi", pct: 35, cls: "bg-gold-400" },
    { name: "Baraka", pct: 25, cls: "bg-navy-600" },
  ];
  return (
    <div className={className}>
      <div className="flex h-2.5 overflow-hidden rounded-full">
        {parts.map((p) => (
          <span key={p.name} className={p.cls} style={{ width: `${p.pct}%` }} />
        ))}
      </div>
      <div className="mt-2 flex justify-between text-[0.7rem] font-medium text-ink-600">
        {parts.map((p) => (
          <span key={p.name} className="inline-flex items-center gap-1">
            <span className={`size-2 rounded-full ${p.cls}`} />
            {p.name}
          </span>
        ))}
      </div>
    </div>
  );
}
