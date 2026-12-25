import type { Metadata } from "next";
import { ChartCard } from "@/components/charts/chart-card";
import { TrendChart } from "@/components/charts/trend-chart";
import { Card, EmptyState, Legend, PageHeader, SegmentedLinks } from "@/components/ui";
import { COLORS } from "@/lib/colors";
import { comparePeriods, groupByPeriod, rollingMean, toDayPoints, type MetricKey } from "@/lib/data/aggregate";
import { addDays, monthStart, weekStart } from "@/lib/dates";
import { formatDay, formatValue, type ValueFormat } from "@/lib/format";
import { oneOf } from "@/lib/params";
import { getContext } from "@/lib/server/context";

export const metadata: Metadata = { title: "Analytics" };

const VIEWS = ["week", "month"] as const;
const COMPARE = ["7", "30", "90"] as const;
const METRICS: { key: MetricKey; label: string; unit: string; color: string; format: ValueFormat; kind: "bar" | "line" }[] = [
  { key: "steps", label: "Schritte", unit: "", color: COLORS.steps, format: "int", kind: "bar" },
  { key: "activeMinutes", label: "Aktive Minuten", unit: "", color: COLORS.active, format: "minutes", kind: "bar" },
  { key: "sleep", label: "Schlafdauer", unit: "", color: COLORS.sleep, format: "hours", kind: "bar" },
  { key: "restingHr", label: "Ruhepuls", unit: "bpm", color: COLORS.heart, format: "decimal1", kind: "line" },
  { key: "hrv", label: "HRV", unit: "ms", color: COLORS.hrv, format: "decimal1", kind: "line" },
];
const KEYS = METRICS.map((m) => m.key);

const HISTORY_SERIES = (color: string) => [
  { key: "value", label: "Tageswert", color: COLORS.neutral, muted: true },
  { key: "smooth", label: "7-Tage-Schnitt", color },
];

export default async function AnalyticsPage({ searchParams }: PageProps<"/analytics">) {
  const params = await searchParams;
  const view = oneOf(params, "view", VIEWS, "week");
  const compare = oneOf(params, "compare", COMPARE, "30");
  const metricKey = oneOf(params, "metric", KEYS, "steps");
  const { repo, today, yesterday } = await getContext();
  const from = monthStart(addDays(today, -365));
  const [daily, sleep] = await Promise.all([repo.daily(from, today), repo.sleep(from, today)]);
  const points = toDayPoints(daily, sleep, from, today);
  const href = (next: Record<string, string>) => `/analytics?${new URLSearchParams({ view, compare, metric: metricKey, ...next })}`;

  // Der laufende Tag ist unvollständig und würde Durchschnitte verfälschen.
  const complete = points.filter((p) => p.date < today);
  const chartFrom = view === "week" ? weekStart(addDays(today, -7 * 11)) : from;
  const grouped = groupByPeriod(complete.filter((p) => p.date >= chartFrom), view);
  const dateLabel = view === "week" ? "Woche" : "Monat";
  const comparison = comparePeriods(complete, yesterday, Number(compare));
  const n = Number(compare);
  const metric = METRICS.find((m) => m.key === metricKey)!;
  const smooth = rollingMean(complete.map((p) => p[metric.key]));
  const history = complete.map((p, i) => ({ date: p.date, value: p[metric.key], smooth: smooth[i] }));
  const show = (v: number | null, m: (typeof METRICS)[number]) => (v === null ? "Keine Daten" : `${formatValue(v, m.format)}${m.unit ? ` ${m.unit}` : ""}`);
  const periodName = (date: string) => view === "week" ? formatDay(date) : new Intl.DateTimeFormat("de-CH", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(date));

  return (
    <>
      <PageHeader title="Analytics" subtitle="Übersichten, Vergleiche und langfristige Entwicklung" />

      <Card>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-semibold">Zeiträume vergleichen</h2>
            <p className="mt-0.5 text-sm text-muted">
              {formatDay(addDays(yesterday, -(n - 1)))} bis {formatDay(yesterday)} gegenüber den {n} Tagen davor, Tagesdurchschnitt
            </p>
          </div>
          <SegmentedLinks label="Vergleichszeitraum" active={compare} options={COMPARE.map((c) => ({ value: c, label: `${c} Tage`, href: href({ compare: c }) }))} />
        </div>
        <div className="relative overflow-x-auto">
          <table className="w-full min-w-[620px] text-left text-sm tabular-nums">
            <thead className="text-xs text-muted">
              <tr>
                {["Messgrösse", "Aktuell", "Davor", "Veränderung", "Tage mit Daten"].map((h, i) => (
                  <th key={h} scope="col" className={`py-2 font-normal ${i ? "text-right" : ""}`}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {comparison.map((c) => {
                const m = METRICS.find((x) => x.key === c.key)!;
                return (
                  <tr key={c.key} className="border-t border-line">
                    <td className="py-3">
                      <span className="flex items-center gap-2.5">
                        <span className="size-2 rounded-full" style={{ background: m.color }} aria-hidden />
                        {m.label}
                      </span>
                    </td>
                    <td className="py-3 text-right font-medium">{show(c.current, m)}</td>
                    <td className="py-3 text-right text-muted">{show(c.previous, m)}</td>
                    <td className="py-3 text-right">{c.changePct === null ? "–" : `${formatValue(c.changePct, "signed1")} %`}</td>
                    <td className="py-3 text-right text-muted">{c.currentDays} / {c.previousDays}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>

      <div className="mt-8 mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-bold tracking-tight">{view === "week" ? "Wochenübersicht" : "Monatsübersicht"}</h2>
        <SegmentedLinks label="Übersicht" active={view} options={[{ value: "week", label: "Wochen", href: href({ view: "week" }) }, { value: "month", label: "Monate", href: href({ view: "month" }) }]} />
      </div>
      <div className="grid gap-4 lg:grid-cols-2 2xl:grid-cols-3">
        {METRICS.map((m) => {
          const data = grouped.map((g) => ({ date: g.date, value: g[m.key] }));
          const hasData = data.some((d) => d.value !== null);
          return (
            <ChartCard
              key={m.key}
              className="lg:last:col-span-2"
              title={m.label}
              subtitle={`Tagesdurchschnitt pro ${dateLabel}${m.unit ? `, ${m.unit}` : ""}`}
              table={hasData ? { columns: [view === "week" ? "Woche ab" : "Monat", m.label], rows: data.map((d) => [periodName(d.date), show(d.value, m)]).reverse() } : undefined}
            >
              {hasData ? (
                <TrendChart data={data} kind={m.kind} format={m.format} dateLabel={dateLabel} series={[{ key: "value", label: m.label, color: m.color }]} height={200} />
              ) : (
                <EmptyState title="Keine Daten im Zeitraum" />
              )}
            </ChartCard>
          );
        })}
      </div>

      <div className="mt-8 mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-bold tracking-tight">Historie</h2>
        <SegmentedLinks label="Messgrösse" active={metricKey} options={METRICS.map((m) => ({ value: m.key, label: m.label, href: href({ metric: m.key }) }))} />
      </div>
      <ChartCard
        title={metric.label}
        subtitle={`Letzte 12 Monate${metric.unit ? `, ${metric.unit}` : ""}`}
        legend={history.some((h) => h.value !== null) && <Legend items={HISTORY_SERIES(metric.color)} />}
        table={history.some((h) => h.value !== null) ? { columns: ["Tag", metric.label], rows: history.map((h) => [formatDay(h.date, "weekday"), show(h.value, metric)]).reverse() } : undefined}
      >
        {history.some((h) => h.value !== null) ? (
          <TrendChart data={history} kind="line" format={metric.format} series={HISTORY_SERIES(metric.color)} height={280} />
        ) : (
          <EmptyState title="Noch keine Historie" hint="Nach der ersten Synchronisation erscheinen hier deine Tageswerte." />
        )}
      </ChartCard>
    </>
  );
}
