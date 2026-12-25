import { Bike, Dumbbell, Footprints, Waves } from "lucide-react";
import Link from "next/link";
import { LEVEL_ICON, WeekStrip } from "@/components/coach";
import { ChartCard } from "@/components/charts/chart-card";
import { HeartRateChart } from "@/components/charts/heart-rate-chart";
import { Hypnogram } from "@/components/charts/hypnogram";
import { Card, EmptyState, PageHeader, StatTile } from "@/components/ui";
import { COLORS } from "@/lib/colors";
import { activeMinutes, durationMinutes, fillDays, mainSleepByDate, mean } from "@/lib/data/aggregate";
import type { ActivityCategory, DailyMetrics } from "@/lib/data/types";
import { addDays, localDate, startOfDay } from "@/lib/dates";
import { formatDay, formatMinutes, formatTime, formatValue, relativeDay, type ValueFormat } from "@/lib/format";
import { getCoach } from "@/lib/server/coach";
import { getContext } from "@/lib/server/context";

const ICONS: Record<ActivityCategory, typeof Bike> = { run: Footprints, bike: Bike, swim: Waves, other: Dumbbell };

export default async function OverviewPage() {
  const { repo, today, yesterday, timeZone } = await getContext();
  const from = addDays(today, -30);
  const dayStart = startOfDay(today, timeZone).toISOString();
  const dayEnd = startOfDay(addDays(today, 1), timeZone).toISOString();
  const [rows, sleep, activities, latestHr, heartRate] = await Promise.all([
    repo.daily(from, today),
    repo.sleep(from, today),
    repo.activities(addDays(today, -13), today),
    repo.latestHeartRate(),
    repo.heartRate(dayStart, dayEnd, 300),
  ]);
  const coach = await getCoach();
  const LevelIcon = LEVEL_ICON[coach.readiness.level];
  const days = fillDays(rows, from, today);
  const nights = mainSleepByDate(sleep);
  const sleepByDay = days.map((d) => nights.get(d.date)?.minutesAsleep ?? null);
  const todayRow = days[days.length - 1];

  /** Tageswerte wie Ruhepuls erscheinen oft verzögert: neuester Wert der letzten 7 Tage, mit Datum. */
  const latest = (pick: (d: DailyMetrics, i: number) => number | null) => {
    for (let i = days.length - 1; i >= days.length - 7; i--) {
      const value = pick(days[i], i);
      if (value !== null) return { value, index: i, when: relativeDay(days[i].date, today, yesterday) };
    }
    return null;
  };
  const versusMean = (
    pick: (d: DailyMetrics, i: number) => number | null,
    index: number,
    value: number,
    format: ValueFormat,
  ) => {
    const past = days.slice(0, index).map(pick);
    const avg = mean(past);
    if (avg === null || past.filter((v) => v !== null).length < 7) return undefined;
    const diff = value - avg;
    const sign = diff >= 0 ? "+" : "−";
    return `${sign}${formatValue(Math.abs(diff), format)} zum 30-Tage-Schnitt`;
  };

  const rhr = latest((d) => d.restingHr);
  const hrv = latest((d) => d.hrvMs);
  const night = latest((_, i) => sleepByDay[i]);
  const active = activeMinutes(todayRow);
  const lastNight = night ? nights.get(days[night.index].date) : undefined;
  const last14 = days.slice(-14);
  const hrDay = latestHr ? localDate(latestHr.measuredAt, timeZone) : null;

  return (
    <>
      <PageHeader title="Overview" subtitle={formatDay(today, "long")} />
      <Card className="mb-4 grid gap-6 xl:grid-cols-2 xl:gap-10">
        <div className="flex flex-col">
          <h2 className="flex items-start gap-3 text-2xl font-bold tracking-tight">
            <LevelIcon size={26} className="mt-1 shrink-0" aria-hidden />
            {coach.advice.title}
          </h2>
          <p className="mt-2 max-w-prose text-sm text-muted">{coach.advice.text}</p>
          <div className="mt-4 flex flex-wrap gap-2 xl:mt-auto xl:pt-4">
            <Link href="/training" className="btn">Warum?</Link>
            {coach.available && coach.nutrition.status !== "minor" && (
              <Link href="/nutrition" className="btn">
                {coach.nutrition.status === "ok" ? `Tagesziel ${formatValue(coach.nutrition.target, "int")} kcal` : "Kalorienziel einrichten"}
              </Link>
            )}
          </div>
        </div>
        <div>
          <p className="mb-3 text-sm text-muted">Diese Woche{coach.split ? `, ${coach.split.name}` : ""}</p>
          <WeekStrip plan={coach.profile.plan} sessions={coach.sessions} today={today} />
        </div>
      </Card>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <StatTile
          label="Herzfrequenz"
          color={COLORS.heart}
          value={latestHr ? formatValue(latestHr.bpm, "int") : null}
          unit="bpm"
          when={latestHr && hrDay ? `${relativeDay(hrDay, today, yesterday)}, ${formatTime(latestHr.measuredAt, timeZone)}` : undefined}
          note="Letzter synchronisierter Messwert, nicht live"
          emptyHint="In den letzten 24 Stunden vor der Synchronisation gab es keine Messung."
        />
        <StatTile
          label="Ruhepuls"
          color={COLORS.heart}
          value={rhr ? formatValue(rhr.value, "int") : null}
          unit="bpm"
          when={rhr?.when}
          note={rhr ? versusMean((d) => d.restingHr, rhr.index, rhr.value, "decimal1") : undefined}
          emptyHint="Google hat in den letzten 7 Tagen keinen Ruhepuls berechnet."
          spark={last14.map((d) => d.restingHr)}
        />
        <StatTile
          label="HRV"
          color={COLORS.hrv}
          value={hrv ? formatValue(hrv.value, "int") : null}
          unit="ms"
          when={hrv?.when}
          note={hrv ? versusMean((d) => d.hrvMs, hrv.index, hrv.value, "decimal1") : undefined}
          emptyHint="In den letzten 7 Tagen kam kein HRV-Wert. Trage dein Gerät auch nachts."
          spark={last14.map((d) => d.hrvMs)}
        />
        <StatTile
          label="Schritte"
          color={COLORS.steps}
          value={todayRow.steps !== null ? formatValue(todayRow.steps, "int") : null}
          when="Heute bisher"
          note={todayRow.distanceM !== null ? `${formatValue(todayRow.distanceM, "km")} Distanz` : undefined}
          emptyHint="Für heute wurden noch keine Schritte übertragen."
          spark={last14.map((d) => d.steps)}
        />
        <StatTile
          label="Schlafdauer"
          color={COLORS.sleep}
          value={night ? formatMinutes(night.value) : null}
          when={night?.when}
          note={night ? versusMean((_, i) => sleepByDay[i], night.index, night.value, "hours") : undefined}
          emptyHint="In den letzten 7 Tagen wurde kein Schlaf aufgezeichnet."
          spark={sleepByDay.slice(-14)}
        />
        <StatTile
          label="Aktive Minuten"
          color={COLORS.active}
          value={active !== null ? formatValue(active, "int") : null}
          unit="min"
          when="Heute bisher"
          note="Moderate und intensive Aktivität"
          emptyHint="Für heute wurden noch keine aktiven Minuten übertragen."
          spark={last14.map(activeMinutes)}
        />
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-3">
        <ChartCard
          className="xl:col-span-2"
          title="Herzfrequenz heute"
          subtitle="Mittelwert je 5 Minuten, Fläche zeigt Minimum bis Maximum"
          table={
            heartRate.length
              ? {
                  columns: ["Uhrzeit", "Ø bpm", "Min.", "Max."],
                  rows: heartRate.map((b) => [
                    formatTime(b.time, timeZone),
                    formatValue(b.avg, "int"),
                    formatValue(b.min, "int"),
                    formatValue(b.max, "int"),
                  ]),
                }
              : undefined
          }
        >
          {heartRate.length ? (
            <HeartRateChart buckets={heartRate} from={dayStart} to={dayEnd} windowSeconds={300} timeZone={timeZone} height={260} />
          ) : (
            <EmptyState title="Heute noch keine Herzfrequenzdaten" hint="Synchronisiere dein Gerät mit der Google-Health-App und danach dieses Dashboard." />
          )}
        </ChartCard>

        <Card>
          <div className="mb-3 flex items-baseline justify-between">
            <h2 className="font-semibold">Letzte Aktivitäten</h2>
            <Link href="/activity" className="-my-3 py-3 text-sm text-muted hover:text-ink">Alle</Link>
          </div>
          {activities.length ? (
            <ul className="divide-y divide-line">
              {activities.slice(0, 5).map((a) => {
                const Icon = ICONS[a.category];
                return (
                  <li key={a.id}>
                    <Link href={`/activity/${encodeURIComponent(a.id)}`} className="-mx-2 flex items-center gap-3 rounded-lg px-2 py-2.5 hover:bg-raised">
                      <Icon size={18} strokeWidth={1.75} className="shrink-0 text-muted" aria-hidden />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium">{a.name}</span>
                        <span className="block text-xs text-muted">{relativeDay(a.localDate, today, yesterday)}</span>
                      </span>
                      <span className="text-right text-sm tabular-nums">
                        {a.distanceM ? formatValue(a.distanceM, "km") : formatMinutes(durationMinutes(a))}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          ) : (
            <EmptyState title="Keine Aktivitäten" hint="In den letzten 14 Tagen wurde keine Aktivität aufgezeichnet." />
          )}
        </Card>
      </div>

      <Card className="mt-4">
        <div className="mb-4 flex items-baseline justify-between">
          <h2 className="font-semibold">Schlafverlauf{night ? `, ${night.when.toLowerCase() === "heute" ? "letzte Nacht" : night.when}` : ""}</h2>
          <Link href="/sleep" className="-my-3 py-3 text-sm text-muted hover:text-ink">Details</Link>
        </div>
        {lastNight?.stages.length ? (
          <Hypnogram session={lastNight} timeZone={timeZone} />
        ) : (
          <EmptyState title="Kein Schlafverlauf verfügbar" hint="Für die letzten Nächte liegen keine Schlafphasen vor." />
        )}
      </Card>
    </>
  );
}
