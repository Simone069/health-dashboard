export function ChartTooltip({
  title,
  rows,
  footer,
}: {
  title: string;
  rows: { label: string; value: string; color: string }[];
  footer?: string;
}) {
  return (
    <div className="rounded-xl border border-white/10 bg-raised px-3 py-2 text-xs shadow-xl">
      <p className="mb-1.5 text-muted">{title}</p>
      {rows.map((r) => (
        <p key={r.label} className="flex items-center gap-2 py-0.5">
          <span className="size-2 rounded-full" style={{ background: r.color }} aria-hidden />
          <span className="text-muted">{r.label}</span>
          <span className="ml-auto pl-4 font-medium text-ink">{r.value}</span>
        </p>
      ))}
      {footer && <p className="mt-1.5 border-t border-line pt-1.5 text-muted">{footer}</p>}
    </div>
  );
}
