import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChartCard } from "@/components/charts/chart-card";
import { HeartRateChart } from "@/components/charts/heart-rate-chart";
import { Card, EmptyState, MiniStat, PageHeader } from "@/components/ui";
import { durationMinutes } from "@/lib/data/aggregate";
import { formatDay, formatMinutes, formatPace, formatTime, formatValue } from "@/lib/format";
import { getContext } from "@/lib/server/context";

export const metadata: Metadata = { title: "Aktivität" };

export default async function ActivityDetailPage({ params }: PageProps<"/activity/[id]">) {
  const { id } = await params;
  const { repo, timeZone } = await getContext();
  const a = await repo.activity(decodeURIComponent(id));
  if (!a) notFound();
  const hr = await repo.heartRate(a.startTime, a.endTime, 60);
  const pace = formatPace(a.category, a.distanceM, a.activeSeconds);
  const zones = [
    { label: "Leicht", seconds: a.zoneLightS },
    { label: "Moderat", seconds: a.zoneModerateS },
    { label: "Intensiv", seconds: a.zoneVigorousS },
    { label: "Spitze", seconds: a.zonePeakS },
  ];
  const zoneMax = Math.max(0, ...zones.map((z) => z.seconds ?? 0));

  return (
    <>
      <Link href="/activity" className="mb-4 inline-flex items-center gap-2 text-sm text-muted hover:text-ink">
        <ArrowLeft size={16} aria-hidden /> Alle Aktivitäten
      </Link>
      <PageHeader
        title={a.name}
        subtitle={`${formatDay(a.localDate, "long")}, ${formatTime(a.startTime, timeZone)}–${formatTime(a.endTime, timeZone)} Uhr`}
      />
      <Card>
        <dl className="grid grid-cols-2 gap-5 sm:grid-cols-4 xl:grid-cols-7">
          <MiniStat label="Dauer" value={durationMinutes(a)} format="hours" />
          <MiniStat label="Distanz" value={a.distanceM} format="km" />
          <div>
            <dt className="text-xs text-muted">Tempo</dt>
            <dd className="mt-1 text-lg font-semibold">{pace ?? <span className="text-sm font-normal text-faint">Keine Daten</span>}</dd>
          </div>
          <MiniStat label="Ø Puls (bpm)" value={a.avgHr} format="int" />
          <MiniStat label="Kalorien (kcal)" value={a.caloriesKcal} format="int" />
          {a.category === "swim" ? (
            <MiniStat label="Bahnen" value={a.swimLengths} format="int" hint={a.poolLengthM ? `à ${a.poolLengthM} m` : undefined} />
          ) : (
            <MiniStat label="Höhenmeter" value={a.elevationM} format="int" />
          )}
          <MiniStat label="Aktivzonenminuten" value={a.activeZoneMinutes} format="int" />
        </dl>
      </Card>
      <div className="mt-4 grid gap-4 xl:grid-cols-3">
        <ChartCard
          className="xl:col-span-2"
          title="Herzfrequenzverlauf"
          subtitle="Mittelwert pro Minute, Fläche zeigt Minimum bis Maximum"
          table={
            hr.length
              ? { columns: ["Uhrzeit", "Ø bpm", "Min.", "Max."], rows: hr.map((b) => [formatTime(b.time, timeZone), formatValue(b.avg, "int"), formatValue(b.min, "int"), formatValue(b.max, "int")]) }
              : undefined
          }
        >
          {hr.length ? (
            <HeartRateChart buckets={hr} from={a.startTime} to={a.endTime} windowSeconds={60} timeZone={timeZone} height={300} />
          ) : (
            <EmptyState title="Kein Herzfrequenzverlauf" hint="Google liefert für diese Aktivität keine Herzfrequenzdaten, oder sie wurden noch nicht synchronisiert." />
          )}
        </ChartCard>
        <Card>
          <h2 className="font-semibold">Zeit in Pulszonen</h2>
          {zoneMax > 0 ? (
            <ul className="mt-5 space-y-5">
              {zones.map((z) => (
                <li key={z.label}>
                  <div className="mb-1.5 flex justify-between text-sm">
                    <span className="text-muted">{z.label}</span>
                    <span>{z.seconds === null ? "–" : formatMinutes(z.seconds / 60)}</span>
                  </div>
                  <div className="h-2 rounded-r bg-heart/15">
                    <div className="h-full rounded-r bg-heart" style={{ width: `${((z.seconds ?? 0) / zoneMax) * 100}%` }} />
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState title="Keine Zonendaten" hint="Google liefert für diese Aktivität keine Pulszonen." />
          )}
        </Card>
      </div>
    </>
  );
}
