import { ChevronRight } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { ChartCard } from "@/components/charts/chart-card";
import { HeartRateChart } from "@/components/charts/heart-rate-chart";
import { TrendChart } from "@/components/charts/trend-chart";
import { Card, EmptyState, Legend, MiniStat, PageHeader, SegmentedLinks } from "@/components/ui";
import { CATEGORY_COLORS } from "@/lib/colors";
import { activityMinutes, durationMinutes, sum } from "@/lib/data/aggregate";
import { CATEGORY_LABELS } from "@/lib/data/categories";
import type { ActivityCategory } from "@/lib/data/types";
import { addDays } from "@/lib/dates";
import { formatDay, formatMinutes, formatPace, formatValue } from "@/lib/format";
import { oneOf } from "@/lib/params";
import { getContext } from "@/lib/server/context";

export const metadata: Metadata = { title: "Activity" };

const RANGES = ["7", "30", "90"] as const;
const SPORTS = ["all", "run", "bike", "swim", "other"] as const;
const CATEGORIES: ActivityCategory[] = ["run", "bike", "swim", "other"];

export default async function ActivityPage({ searchParams }: PageProps<"/activity">) {
  const params = await searchParams;
  const range = oneOf(params, "range", RANGES, "30");
  const sport = oneOf(params, "sport", SPORTS, "all");
  const { repo, today, timeZone } = await getContext();
  const from = addDays(today, -(Number(range) - 1));
  const all = await repo.activities(from, today);
  const shown = sport === "all" ? all : all.filter((a) => a.category === sport);
  const bucket = range === "90" ? "week" : "day";
  const chart = activityMinutes(shown, from, today, bucket);
  const visible = CATEGORIES.filter((c) => (sport === "all" ? c !== "other" || all.some((a) => a.category === "other") : c === sport));
  const latest = shown[0];
  const latestHr = latest ? await repo.heartRate(latest.startTime, latest.endTime, 60) : [];

  return (
    <>
      <PageHeader title="Activity" subtitle="Laufen, Velo, Schwimmen und weitere Aktivitäten">
        <div className="flex max-w-full flex-wrap gap-2">
          <SegmentedLinks
            label="Sportart"
            active={sport}
            options={SPORTS.map((s) => ({ value: s, label: s === "all" ? "Alle" : CATEGORY_LABELS[s], href: `/activity?range=${range}&sport=${s}` }))}
          />
          <SegmentedLinks
            label="Zeitraum"
            active={range}
            options={RANGES.map((r) => ({ value: r, label: `${r} Tage`, href: `/activity?range=${r}&sport=${sport}` }))}
          />
        </div>
      </PageHeader>

      <div className="grid gap-4 md:grid-cols-3">
        {(["run", "bike", "swim"] as const).map((c) => {
          const items = all.filter((a) => a.category === c);
          return (
            <Card key={c}>
              <h2 className="flex items-center gap-2 text-sm text-muted">
                <span className="size-2 rounded-full" style={{ background: CATEGORY_COLORS[c] }} aria-hidden />
                {CATEGORY_LABELS[c]}
              </h2>
              {items.length ? (
                <dl className="mt-4 grid grid-cols-3 gap-3">
                  <MiniStat label="Anzahl" value={items.length} format="int" />
                  <MiniStat label="Dauer" value={sum(items.map(durationMinutes))} format="hours" />
                  <MiniStat label="Distanz" value={sum(items.map((a) => a.distanceM))} format="km" />
                </dl>
              ) : (
                <p className="mt-4 text-sm text-muted">Keine Aktivität in den letzten {range} Tagen.</p>
              )}
            </Card>
          );
        })}
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-2">
        <ChartCard
          title="Aktivitätsdauer"
          subtitle={bucket === "week" ? "Pro Woche" : "Pro Tag"}
          legend={visible.length > 1 && shown.length > 0 && <Legend items={visible.map((c) => ({ label: CATEGORY_LABELS[c], color: CATEGORY_COLORS[c] }))} />}
          table={
            shown.length
              ? {
                  columns: [bucket === "week" ? "Woche ab" : "Tag", ...visible.map((c) => CATEGORY_LABELS[c])],
                  rows: chart.map((r) => [formatDay(r.date, "weekday"), ...visible.map((c) => formatMinutes(r[c]))]).reverse(),
                }
              : undefined
          }
        >
          {shown.length ? (
            <TrendChart
              data={chart}
              kind="bar"
              format="hours"
              dateLabel={bucket === "week" ? "Woche" : "Tag"}
              series={visible.map((c) => ({ key: c, label: CATEGORY_LABELS[c], color: CATEGORY_COLORS[c] }))}
            />
          ) : (
            <EmptyState title="Keine Aktivitäten im Zeitraum" hint="Wähle einen längeren Zeitraum oder eine andere Sportart." />
          )}
        </ChartCard>

        <ChartCard title="Herzfrequenzverlauf" subtitle={latest ? `${latest.name}, ${formatDay(latest.localDate, "weekday")} (neueste Aktivität)` : undefined}>
          {latest && latestHr.length ? (
            <HeartRateChart buckets={latestHr} from={latest.startTime} to={latest.endTime} windowSeconds={60} timeZone={timeZone} />
          ) : (
            <EmptyState title="Kein Herzfrequenzverlauf" hint={latest ? "Google liefert für diese Aktivität keine Herzfrequenzdaten." : "Es gibt keine Aktivität im gewählten Zeitraum."} />
          )}
        </ChartCard>
      </div>

      <Card className="mt-4">
        <h2 className="mb-2 font-semibold">Alle Aktivitäten</h2>
        {shown.length ? (
          <div className="relative overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-sm tabular-nums">
              <thead className="text-xs text-muted">
                <tr>
                  <th className="py-2 font-normal">Aktivität</th>
                  <th className="py-2 font-normal">Datum</th>
                  <th className="py-2 text-right font-normal">Dauer</th>
                  <th className="py-2 text-right font-normal">Distanz</th>
                  <th className="py-2 text-right font-normal">Tempo</th>
                  <th className="py-2 text-right font-normal">Ø Puls</th>
                  <th className="w-8"><span className="sr-only">Details</span></th>
                </tr>
              </thead>
              <tbody>
                {shown.map((a) => (
                  <tr key={a.id} className="border-t border-line hover:bg-raised/60">
                    <td className="py-3">
                      <Link href={`/activity/${encodeURIComponent(a.id)}`} className="flex items-center gap-2.5 font-medium">
                        <span className="size-2 rounded-full" style={{ background: CATEGORY_COLORS[a.category] }} aria-hidden />
                        {a.name}
                      </Link>
                    </td>
                    <td className="py-3 text-muted">{formatDay(a.localDate, "weekday")}</td>
                    <td className="py-3 text-right">{formatMinutes(durationMinutes(a))}</td>
                    <td className="py-3 text-right">{formatValue(a.distanceM, "km")}</td>
                    <td className="py-3 text-right">{formatPace(a.category, a.distanceM, a.activeSeconds) ?? "–"}</td>
                    <td className="py-3 text-right">{a.avgHr ? `${a.avgHr} bpm` : "–"}</td>
                    <td className="py-3 text-faint"><ChevronRight size={16} className="ml-auto" aria-hidden /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState title="Keine Aktivitäten im Zeitraum" />
        )}
      </Card>
    </>
  );
}
