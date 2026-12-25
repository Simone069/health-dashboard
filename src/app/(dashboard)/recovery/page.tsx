import type { Metadata } from "next";
import Link from "next/link";
import { ChartCard } from "@/components/charts/chart-card";
import { TrendChart } from "@/components/charts/trend-chart";
import { EmptyState, PageHeader, SegmentedLinks } from "@/components/ui";
import { COLORS } from "@/lib/colors";
import { fillDays, mean, skinTempDelta } from "@/lib/data/aggregate";
import type { DailyMetrics } from "@/lib/data/types";
import { addDays } from "@/lib/dates";
import { formatDay, formatValue, type ValueFormat } from "@/lib/format";
import { oneOf } from "@/lib/params";
import { getContext } from "@/lib/server/context";

export const metadata: Metadata = { title: "Recovery" };

const RANGES = ["30", "90", "180"] as const;

type Metric = {
  title: string;
  unit: string;
  description: string;
  color: string;
  format: ValueFormat;
  pick: (d: DailyMetrics) => number | null;
  empty: string;
};

const MAIN: Metric[] = [
  { title: "HRV", unit: "ms", description: "RMSSD, Tagesdurchschnitt", color: COLORS.hrv, format: "decimal1", pick: (d) => d.hrvMs, empty: "Für HRV braucht es ein kompatibles Gerät, das du auch nachts trägst." },
  { title: "Ruhepuls", unit: "bpm", description: "Tageswert von Google", color: COLORS.heart, format: "int", pick: (d) => d.restingHr, empty: "Google hat im Zeitraum keinen Ruhepuls berechnet." },
];

const MORE: Metric[] = [
  { title: "Atemfrequenz", unit: "Atemzüge/min", description: "Tagesdurchschnitt", color: COLORS.steps, format: "decimal1", pick: (d) => d.respiratoryRate, empty: "Keine Atemfrequenz im Zeitraum." },
  { title: "Sauerstoffsättigung", unit: "%", description: "SpO₂, Durchschnitt im Schlaf", color: COLORS.steps, format: "decimal1", pick: (d) => d.spo2Avg, empty: "Dein Gerät hat im Zeitraum kein SpO₂ geliefert." },
  { title: "Hauttemperatur", unit: "°C", description: "Abweichung vom persönlichen 30-Tage-Basiswert", color: COLORS.active, format: "signed1", pick: skinTempDelta, empty: "Keine Hauttemperatur oder noch kein Basiswert vorhanden." },
  { title: "VO₂max", unit: "ml/kg/min", description: "Kardio-Fitness, Tageswert", color: COLORS.hrv, format: "decimal1", pick: (d) => d.vo2Max, empty: "Google hat im Zeitraum kein VO₂max bestimmt." },
];

export default async function RecoveryPage({ searchParams }: PageProps<"/recovery">) {
  const range = oneOf(await searchParams, "range", RANGES, "30");
  const { repo, today } = await getContext();
  const from = addDays(today, -(Number(range) - 1));
  const days = fillDays(await repo.daily(from, today), from, today);

  const render = (m: Metric, height: number) => {
    const data = days.map((d) => ({ date: d.date, value: m.pick(d) }));
    const present = data.filter((d) => d.value !== null);
    const last = present.at(-1);
    const average = mean(data.map((d) => d.value));
    return (
      <ChartCard
        key={m.title}
        title={m.title}
        subtitle={m.description}
        table={
          present.length
            ? { columns: ["Tag", `${m.title} (${m.unit})`], rows: data.map((d) => [formatDay(d.date, "weekday"), d.value === null ? "Keine Daten" : formatValue(d.value, m.format)]).reverse() }
            : undefined
        }
      >
        {last && average !== null ? (
          <>
            <p className="mb-3 text-3xl font-bold tracking-tight">
              {formatValue(last.value, m.format)}
              <span className="ml-1.5 text-base font-normal text-muted">{m.unit}</span>
              <span className="ml-3 text-xs font-normal text-faint">{last.date === today ? "Heute" : formatDay(last.date, "weekday")}</span>
            </p>
            <TrendChart data={data} kind="line" format={m.format} series={[{ key: "value", label: m.title, color: m.color }]} reference={{ value: average, label: "Ø" }} height={height} />
          </>
        ) : (
          <EmptyState title="Keine Daten im Zeitraum" hint={m.empty} />
        )}
      </ChartCard>
    );
  };

  return (
    <>
      <PageHeader title="Recovery" subtitle="Erholungswerte im Vergleich zu deinem eigenen Durchschnitt">
        <SegmentedLinks label="Zeitraum" active={range} options={RANGES.map((r) => ({ value: r, label: `${r} Tage`, href: `/recovery?range=${r}` }))} />
      </PageHeader>
      <div className="grid gap-4 xl:grid-cols-2">{MAIN.map((m) => render(m, 260))}</div>
      <h2 className="mt-8 mb-4 text-xl font-bold tracking-tight">Weitere Erholungsmetriken</h2>
      <div className="grid gap-4 xl:grid-cols-2">{MORE.map((m) => render(m, 180))}</div>
      <p className="mt-6 text-sm text-muted">
        Google liefert keinen fertigen Erholungswert. Diese Seite zeigt deshalb nur Messwerte. Was sie für dein Training heute bedeuten, steht mit offenen Regeln unter{" "}
        <Link href="/training" className="text-ink underline underline-offset-2">Training</Link>.
      </p>
    </>
  );
}
