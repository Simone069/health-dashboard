import type { Metadata } from "next";
import Link from "next/link";
import { ChartCard } from "@/components/charts/chart-card";
import { Hypnogram } from "@/components/charts/hypnogram";
import { TrendChart } from "@/components/charts/trend-chart";
import { Card, EmptyState, Legend, MiniStat, PageHeader, SegmentedLinks } from "@/components/ui";
import { COLORS, STAGE_COLORS } from "@/lib/colors";
import { mainSleepByDate, mean } from "@/lib/data/aggregate";
import { addDays, eachDay, isDate } from "@/lib/dates";
import { formatDay, formatMinutes, formatTime, formatValue } from "@/lib/format";
import { oneOf } from "@/lib/params";
import { getContext } from "@/lib/server/context";

export const metadata: Metadata = { title: "Sleep" };

const RANGES = ["7", "30", "90"] as const;

export default async function SleepPage({ searchParams }: PageProps<"/sleep">) {
  const params = await searchParams;
  const range = oneOf(params, "range", RANGES, "30");
  const { repo, today, timeZone } = await getContext();
  const from = addDays(today, -(Number(range) - 1));
  const sessions = await repo.sleep(from, today);
  const nights = mainSleepByDate(sessions);
  const dates = eachDay(from, today);
  const available = dates.filter((d) => nights.has(d)).reverse();
  const selected = isDate(params.night) && nights.has(params.night) ? params.night : available[0];
  const night = selected ? nights.get(selected) : undefined;
  const naps = sessions.filter((s) => s.isNap && s.localDate === selected);

  const chart = dates.map((date) => {
    const n = nights.get(date);
    // Nächte ohne Phasen (CLASSIC) erscheinen als eigene Reihe statt als erfundene Aufteilung.
    return {
      date,
      deep: n?.hasStages ? n.minutesDeep : null,
      light: n?.hasStages ? n.minutesLight : null,
      rem: n?.hasStages ? n.minutesRem : null,
      total: n && !n.hasStages ? n.minutesAsleep : null,
    };
  });
  const hasClassic = chart.some((r) => r.total !== null);
  const average = mean(available.map((d) => nights.get(d)?.minutesAsleep));
  const series = [
    { key: "deep", label: "Tief", color: STAGE_COLORS.DEEP },
    { key: "light", label: "Leicht", color: STAGE_COLORS.LIGHT },
    { key: "rem", label: "REM", color: STAGE_COLORS.REM },
    ...(hasClassic ? [{ key: "total", label: "Ohne Phasen", color: COLORS.neutral }] : []),
  ];
  const parts = night
    ? [
        { label: "Tief", minutes: night.minutesDeep, color: STAGE_COLORS.DEEP },
        { label: "Leicht", minutes: night.minutesLight, color: STAGE_COLORS.LIGHT },
        { label: "REM", minutes: night.minutesRem, color: STAGE_COLORS.REM },
        { label: "Wach", minutes: night.minutesAwake, color: STAGE_COLORS.AWAKE },
      ]
    : [];
  const partsTotal = parts.reduce((a, p) => a + (p.minutes ?? 0), 0);

  return (
    <>
      <PageHeader title="Sleep" subtitle="Dauer, Phasen und Verlauf deiner Nächte">
        <SegmentedLinks label="Zeitraum" active={range} options={RANGES.map((r) => ({ value: r, label: `${r} Tage`, href: `/sleep?range=${r}` }))} />
      </PageHeader>

      {night ? (
        <div className="grid gap-4 xl:grid-cols-3">
          <Card>
            <h2 className="text-sm text-muted">Nacht auf {formatDay(night.localDate, "long")}</h2>
            <p className="mt-3 text-4xl font-bold tracking-tight">{night.minutesAsleep !== null ? formatMinutes(night.minutesAsleep) : "–"}</p>
            <p className="mt-2 text-sm text-muted">
              {formatTime(night.startTime, timeZone)} bis {formatTime(night.endTime, timeZone)} Uhr
            </p>
            {night.hasStages && partsTotal > 0 ? (
              <>
                <div className="mt-6 flex h-2 gap-0.5 overflow-hidden rounded-full" aria-hidden>
                  {parts.map((p) => p.minutes ? <span key={p.label} style={{ flexGrow: p.minutes, background: p.color }} /> : null)}
                </div>
                <ul className="mt-5 space-y-2.5 text-sm">
                  {parts.map((p) => (
                    <li key={p.label} className="flex items-center gap-2.5">
                      <span className="size-2.5 rounded-[3px]" style={{ background: p.color }} aria-hidden />
                      <span className="text-muted">{p.label}</span>
                      <span className="ml-auto">{p.minutes === null ? "–" : formatMinutes(p.minutes)}</span>
                      <span className="w-10 text-right text-muted tabular-nums">{p.minutes === null ? "" : `${Math.round((p.minutes / partsTotal) * 100)}%`}</span>
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <p className="mt-5 text-sm text-muted">Für diese Nacht hat Google keine Schlafphasen bestimmt.</p>
            )}
            {naps.length > 0 && (
              <p className="mt-5 border-t border-line pt-4 text-sm text-muted">
                Zusätzlich {naps.length === 1 ? "ein Nickerchen" : `${naps.length} Nickerchen`}
                {naps.every((n) => n.minutesAsleep !== null) && `: ${formatMinutes(naps.reduce((a, n) => a + (n.minutesAsleep ?? 0), 0))}`}
              </p>
            )}
          </Card>
          <Card className="xl:col-span-2">
            <h2 className="mb-5 font-semibold">Schlafverlauf</h2>
            {night.stages.length ? <Hypnogram session={night} timeZone={timeZone} /> : <EmptyState title="Kein Verlauf verfügbar" hint="Google liefert für diese Nacht keine einzelnen Abschnitte." />}
          </Card>
        </div>
      ) : (
        <Card>
          <EmptyState title="Keine Schlafdaten im Zeitraum" hint="Trage dein Gerät nachts und synchronisiere es mit der Google-Health-App." />
        </Card>
      )}

      {night && (
        <>
          <ChartCard
            className="mt-4"
            title="Schlafphasen im Verlauf"
            subtitle={`Letzte ${range} Tage, ${available.length} von ${dates.length} Nächten mit Daten`}
            legend={<Legend items={series.map(({ label, color }) => ({ label, color }))} />}
          >
            <TrendChart data={chart} series={series} kind="bar" format="hours" reference={average !== null ? { value: average, label: "Ø" } : undefined} height={270} />
          </ChartCard>

          <Card className="mt-4">
            <div className="mb-3 flex flex-wrap items-end justify-between gap-4">
              <h2 className="font-semibold">Schlafhistorie</h2>
              <dl className="flex gap-5 sm:gap-8 sm:text-right">
                <MiniStat label="Ø Dauer" value={average} format="hours" />
                <MiniStat label="Ø Tiefschlaf" value={mean(available.map((d) => nights.get(d)?.minutesDeep))} format="hours" />
                <MiniStat label="Ø REM" value={mean(available.map((d) => nights.get(d)?.minutesRem))} format="hours" />
              </dl>
            </div>
            <div className="relative max-h-96 overflow-auto">
              <table className="w-full min-w-[620px] text-left text-sm tabular-nums">
                <thead className="sticky top-0 bg-surface text-xs text-muted">
                  <tr>
                    {["Nacht auf", "Zeitraum", "Dauer", "Tief", "Leicht", "REM", "Wach"].map((h, i) => (
                      <th key={h} scope="col" className={`py-2 font-normal ${i > 1 ? "text-right" : ""}`}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {available.map((d) => {
                    const n = nights.get(d)!;
                    return (
                      <tr key={d} className={`border-t border-line ${d === selected ? "bg-raised/70" : "hover:bg-raised/40"}`}>
                        <td className="py-2.5">
                          <Link href={`/sleep?range=${range}&night=${d}`} aria-current={d === selected ? "true" : undefined} className="font-medium hover:underline">
                            {formatDay(d, "weekday")}
                          </Link>
                        </td>
                        <td className="py-2.5 text-muted">{formatTime(n.startTime, timeZone)}–{formatTime(n.endTime, timeZone)}</td>
                        {[n.minutesAsleep, n.minutesDeep, n.minutesLight, n.minutesRem, n.minutesAwake].map((v, i) => (
                          <td key={i} className="py-2.5 text-right">{formatValue(v, "hours")}</td>
                        ))}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      )}
    </>
  );
}
