import { CircleDashed } from "lucide-react";
import Link from "next/link";
import { formatValue, type ValueFormat } from "@/lib/format";
import { Sparkline } from "./charts/sparkline";

export function PageHeader({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children?: React.ReactNode;
}) {
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-muted">{subtitle}</p>}
      </div>
      {children}
    </header>
  );
}

export function Card({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return (
    <section className={`min-w-0 rounded-[22px] bg-surface p-5 ${className}`}>
      {children}
    </section>
  );
}

/** Wird überall gezeigt, wo Google keine Daten geliefert hat. */
export function EmptyState({ title, hint }: { title: string; hint?: string }) {
  return (
    <div className="flex h-full min-h-40 flex-col items-center justify-center gap-2 px-6 py-8 text-center">
      <CircleDashed size={22} className="text-faint" aria-hidden />
      <p className="text-sm font-medium">{title}</p>
      {hint && <p className="max-w-sm text-sm text-muted">{hint}</p>}
    </div>
  );
}

export function StatTile({
  label,
  value,
  unit,
  when,
  note,
  emptyHint,
  spark,
  color,
}: {
  label: string;
  value: string | null;
  unit?: string;
  when?: string;
  note?: string;
  emptyHint?: string;
  spark?: (number | null)[];
  color: string;
}) {
  return (
    <Card className="flex min-h-44 flex-col">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="flex items-center gap-2 text-sm text-muted">
          <span className="size-2 rounded-full" style={{ background: color }} aria-hidden />
          {label}
        </h2>
        {when && value !== null && <span className="text-xs text-faint">{when}</span>}
      </div>
      {value !== null ? (
        <>
          <p className="mt-3 text-3xl font-bold tracking-tight">
            {value}
            {unit && <span className="ml-1.5 text-base font-normal text-muted">{unit}</span>}
          </p>
          {note && <p className="mt-1 text-xs text-muted">{note}</p>}
        </>
      ) : (
        <>
          <p className="mt-3 text-lg font-medium text-muted">Keine Daten</p>
          {emptyHint && <p className="mt-1 text-xs text-faint">{emptyHint}</p>}
        </>
      )}
      {spark && spark.some((v) => v !== null) && (
        <div className="mt-auto pt-4">
          <Sparkline values={spark} color={color} label={`${label}, letzte ${spark.length} Tage`} />
        </div>
      )}
    </Card>
  );
}

export function MiniStat({
  label,
  value,
  format,
  hint,
}: {
  label: string;
  value: number | null;
  format: ValueFormat;
  hint?: string;
}) {
  return (
    <div>
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="mt-1 text-base font-semibold whitespace-nowrap sm:text-lg">
        {value === null ? <span className="text-sm font-normal text-faint">Keine Daten</span> : formatValue(value, format)}
      </dd>
      {hint && value !== null && <dd className="text-xs text-faint">{hint}</dd>}
    </div>
  );
}

export function SegmentedLinks({
  label,
  options,
  active,
}: {
  label: string;
  options: { value: string; label: string; href: string }[];
  active: string;
}) {
  return (
    <nav aria-label={label} className="flex max-w-full gap-0.5 overflow-x-auto rounded-xl bg-raised/70 p-0.5">
      {options.map((o) => (
        <Link
          key={o.value}
          href={o.href}
          scroll={false}
          aria-current={o.value === active ? "true" : undefined}
          className={`flex min-h-10 shrink-0 items-center rounded-[10px] px-3.5 text-sm font-medium transition-colors pointer-coarse:min-h-11 ${
            o.value === active ? "bg-[#636366] text-ink" : "text-ink/80 hover:text-ink"
          }`}
        >
          {o.label}
        </Link>
      ))}
    </nav>
  );
}

export function Legend({ items }: { items: { label: string; color: string; detail?: string }[] }) {
  return (
    <ul className="flex flex-wrap gap-x-5 gap-y-2 text-xs text-muted">
      {items.map((i) => (
        <li key={i.label} className="flex items-center gap-2">
          <span className="size-2.5 rounded-[3px]" style={{ background: i.color }} aria-hidden />
          {i.label}
          {i.detail && <span className="text-ink">{i.detail}</span>}
        </li>
      ))}
    </ul>
  );
}
