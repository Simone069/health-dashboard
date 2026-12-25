import { addDays, eachDay, monthStart, weekStart } from "@/lib/dates";
import {
  EMPTY_DAY,
  type Activity,
  type ActivityCategory,
  type DailyMetrics,
  type SleepSession,
} from "./types";

/** Mittelwert über vorhandene Werte; `null`, wenn es keine gibt. */
export function mean(values: (number | null | undefined)[]): number | null {
  const present = values.filter((v): v is number => typeof v === "number");
  return present.length ? present.reduce((a, b) => a + b, 0) / present.length : null;
}

export function sum(values: (number | null | undefined)[]): number | null {
  const present = values.filter((v): v is number => typeof v === "number");
  return present.length ? present.reduce((a, b) => a + b, 0) : null;
}

/** Aktive Minuten = moderat + intensiv. Leichte Aktivität wird bewusst nicht mitgezählt. */
export function activeMinutes(d: DailyMetrics): number | null {
  return sum([d.activeMinutesModerate, d.activeMinutesVigorous]);
}

export function skinTempDelta(d: DailyMetrics): number | null {
  return d.skinTempC === null || d.skinTempBaselineC === null
    ? null
    : d.skinTempC - d.skinTempBaselineC;
}

/** Ergänzt fehlende Tage als leere Zeilen, damit Lücken in Diagrammen sichtbar bleiben. */
export function fillDays(rows: DailyMetrics[], from: string, to: string): DailyMetrics[] {
  const byDate = new Map(rows.map((r) => [r.date, r]));
  return eachDay(from, to).map((date) => byDate.get(date) ?? { date, ...EMPTY_DAY });
}

/** Hauptschlaf pro Tag; ohne Markierung von Google zählt die längste Session. */
export function mainSleepByDate(sessions: SleepSession[]): Map<string, SleepSession> {
  const result = new Map<string, SleepSession>();
  for (const s of sessions) {
    if (s.isNap) continue;
    const current = result.get(s.localDate);
    if (
      !current ||
      (s.isMain && !current.isMain) ||
      (s.isMain === current.isMain && (s.minutesAsleep ?? 0) > (current.minutesAsleep ?? 0))
    ) {
      result.set(s.localDate, s);
    }
  }
  return result;
}

export type MetricKey = "steps" | "activeMinutes" | "sleep" | "restingHr" | "hrv";

export type DayPoint = { date: string } & Record<MetricKey, number | null>;

export function toDayPoints(
  daily: DailyMetrics[],
  sleep: SleepSession[],
  from: string,
  to: string,
): DayPoint[] {
  const nights = mainSleepByDate(sleep);
  return fillDays(daily, from, to).map((d) => ({
    date: d.date,
    steps: d.steps,
    activeMinutes: activeMinutes(d),
    sleep: nights.get(d.date)?.minutesAsleep ?? null,
    restingHr: d.restingHr,
    hrv: d.hrvMs,
  }));
}

/** Gleitender 7-Tage-Schnitt; erst ab 4 vorhandenen Werten, sonst Lücke. */
export function rollingMean(values: (number | null)[]): (number | null)[] {
  return values.map((_, i) => {
    const window = values.slice(Math.max(0, i - 6), i + 1);
    return window.filter((v) => v !== null).length >= 4 ? mean(window) : null;
  });
}

export type Period = "week" | "month";

/** Tagesdurchschnitte pro Woche oder Monat. */
export function groupByPeriod(points: DayPoint[], period: Period): DayPoint[] {
  const groups = new Map<string, DayPoint[]>();
  for (const p of points) {
    const key = period === "week" ? weekStart(p.date) : monthStart(p.date);
    groups.set(key, [...(groups.get(key) ?? []), p]);
  }
  return [...groups].map(([date, rows]) => ({ date, ...averages(rows) }));
}

export function averages(rows: DayPoint[]): Record<MetricKey, number | null> {
  return {
    steps: mean(rows.map((r) => r.steps)),
    activeMinutes: mean(rows.map((r) => r.activeMinutes)),
    sleep: mean(rows.map((r) => r.sleep)),
    restingHr: mean(rows.map((r) => r.restingHr)),
    hrv: mean(rows.map((r) => r.hrv)),
  };
}

export type Comparison = {
  key: MetricKey;
  current: number | null;
  previous: number | null;
  currentDays: number;
  previousDays: number;
  /** relative Veränderung in Prozent, null wenn nicht vergleichbar */
  changePct: number | null;
};

/** Vergleicht die letzten `days` abgeschlossenen Tage mit den `days` Tagen davor. */
export function comparePeriods(points: DayPoint[], end: string, days: number): Comparison[] {
  const start = addDays(end, -(days - 1));
  const prevStart = addDays(start, -days);
  const current = points.filter((p) => p.date >= start && p.date <= end);
  const previous = points.filter((p) => p.date >= prevStart && p.date < start);
  const keys: MetricKey[] = ["steps", "activeMinutes", "sleep", "restingHr", "hrv"];
  return keys.map((key) => {
    const a = mean(current.map((p) => p[key]));
    const b = mean(previous.map((p) => p[key]));
    return {
      key,
      current: a,
      previous: b,
      currentDays: current.filter((p) => p[key] !== null).length,
      previousDays: previous.filter((p) => p[key] !== null).length,
      changePct: a === null || b === null || b === 0 ? null : ((a - b) / b) * 100,
    };
  });
}

export function durationMinutes(a: Activity): number {
  return a.activeSeconds !== null
    ? a.activeSeconds / 60
    : (Date.parse(a.endTime) - Date.parse(a.startTime)) / 60_000;
}

export type CategoryMinutes = { date: string } & Record<ActivityCategory, number>;

/** Aktivitätsminuten je Sportart, pro Tag oder pro Woche. Keine Aktivität = 0, das ist ein echter Wert. */
export function activityMinutes(
  activities: Activity[],
  from: string,
  to: string,
  bucket: "day" | "week",
): CategoryMinutes[] {
  const key = (d: string) => (bucket === "week" ? weekStart(d) : d);
  const rows = new Map<string, CategoryMinutes>();
  for (const day of eachDay(from, to)) {
    const k = key(day);
    if (!rows.has(k)) rows.set(k, { date: k, run: 0, bike: 0, swim: 0, other: 0 });
  }
  for (const a of activities) {
    const row = rows.get(key(a.localDate));
    if (row) row[a.category] += durationMinutes(a);
  }
  return [...rows.values()];
}
