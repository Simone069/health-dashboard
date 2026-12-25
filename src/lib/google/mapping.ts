import { focusFromNotes, kindOf } from "@/lib/coach/training";
import { categorize } from "@/lib/data/categories";
import type { SleepStageType } from "@/lib/data/types";
import { localDate } from "@/lib/dates";
import type { DataPoint, GDate, RollupPoint } from "./health-types";

/** Wandelt API-Antworten in Datenbankzeilen um. Fehlende Daten werden `null`, nie 0. */

const num = (v: string | number | undefined | null): number | null => {
  if (v === undefined || v === null || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};
const int = (v: string | number | undefined | null) => {
  const n = num(v);
  return n === null ? null : Math.round(n);
};
const milli = (v: string | number | undefined | null) => {
  const n = num(v);
  return n === null ? null : n / 1000;
};
/** Protobuf-Dauer, z. B. "1830.5s" */
export const seconds = (v: string | undefined): number | null => (v && /^-?[\d.]+s$/.test(v) ? Math.round(parseFloat(v)) : null);

export const fromGDate = (d: GDate) =>
  `${String(d.year).padStart(4, "0")}-${String(d.month).padStart(2, "0")}-${String(d.day).padStart(2, "0")}`;

export type DailyRow = { date: string } & Record<string, number | null | string>;

const rollups: Record<string, (p: RollupPoint) => Record<string, number | null> | null> = {
  // Laut Google gibt es ohne getragenes Gerät gar keinen Eintrag. Ein Eintrag ohne Zahl ist daher eine
  // echte Null (https://developers.google.com/health/data-presence-and-true-zeros).
  steps: (p) => p.steps ? { steps: int(p.steps.countSum) ?? 0 } : null,
  distance: (p) => p.distance ? { distance_m: milli(p.distance.millimetersSum) ?? 0 } : null,
  "total-calories": (p) => p.totalCalories ? { calories_kcal: num(p.totalCalories.kcalSum) } : null,
  "active-minutes": (p) => {
    const levels = p.activeMinutes?.activeMinutesRollupByActivityLevel;
    if (!levels?.length) return null;
    // Google hat den Tag ausgewertet; eine nicht aufgeführte Stufe bedeutet hier wirklich 0 Minuten.
    const of = (level: string) => int(levels.find((l) => l.activityLevel === level)?.activeMinutesSum) ?? 0;
    return { active_minutes_light: of("LIGHT"), active_minutes_moderate: of("MODERATE"), active_minutes_vigorous: of("VIGOROUS") };
  },
  "active-zone-minutes": (p) => {
    const z = p.activeZoneMinutes;
    const parts = z ? [z.sumInFatBurnHeartZone, z.sumInCardioHeartZone, z.sumInPeakHeartZone].map(int).filter((v) => v !== null) : [];
    return parts.length ? { active_zone_minutes: parts.reduce((a, b) => a + b, 0) } : null;
  },
  "heart-rate": (p) =>
    p.heartRate
      ? { hr_avg: num(p.heartRate.beatsPerMinuteAvg), hr_min: num(p.heartRate.beatsPerMinuteMin), hr_max: num(p.heartRate.beatsPerMinuteMax) }
      : null,
};

export function mapWeight(points: RollupPoint[]) {
  return points.flatMap((p) => {
    const grams = num(p.weight?.weightGramsAvg);
    return p.civilStartTime && grams ? [{ date: fromGDate(p.civilStartTime.date), weight_kg: grams / 1000 }] : [];
  });
}

/** Schwerpunkte aus eigenen Notizen zu Krafteinheiten */
export function mapFocusNotes(points: DataPoint[]) {
  return points.flatMap((p) => {
    const e = p.exercise;
    const focus = e && kindOf(e.exerciseType) === "strength" ? focusFromNotes(e.notes) : null;
    return e && focus ? [{ activity_id: pointId(p, e.interval.startTime), focus }] : [];
  });
}

export const ROLLUP_TYPES = Object.keys(rollups);

export function mapDailyRollup(type: string, points: RollupPoint[]): DailyRow[] {
  return points.flatMap((p) => {
    const values = rollups[type](p);
    return p.civilStartTime && values && Object.values(values).some((v) => v !== null)
      ? [{ date: fromGDate(p.civilStartTime.date), ...values }]
      : [];
  });
}

const dailies: Record<string, (p: DataPoint) => { date: GDate; values: Record<string, number | null> } | null> = {
  "daily-resting-heart-rate": ({ dailyRestingHeartRate: d }) => d ? { date: d.date, values: { resting_hr: num(d.beatsPerMinute) } } : null,
  "daily-heart-rate-variability": ({ dailyHeartRateVariability: d }) =>
    d
      ? {
          date: d.date,
          values: {
            hrv_ms: num(d.averageHeartRateVariabilityMilliseconds),
            hrv_deep_ms: num(d.deepSleepRootMeanSquareOfSuccessiveDifferencesMilliseconds),
          },
        }
      : null,
  "daily-respiratory-rate": ({ dailyRespiratoryRate: d }) => d ? { date: d.date, values: { respiratory_rate: num(d.breathsPerMinute) } } : null,
  "daily-oxygen-saturation": ({ dailyOxygenSaturation: d }) => d ? { date: d.date, values: { spo2_avg: num(d.averagePercentage) } } : null,
  "daily-sleep-temperature-derivations": ({ dailySleepTemperatureDerivations: d }) =>
    d
      ? { date: d.date, values: { skin_temp_c: num(d.nightlyTemperatureCelsius), skin_temp_baseline_c: num(d.baselineTemperatureCelsius) } }
      : null,
  "daily-vo2-max": ({ dailyVo2Max: d }) => d ? { date: d.date, values: { vo2_max: num(d.vo2Max) } } : null,
};

export const DAILY_TYPES = Object.keys(dailies);

export function mapDaily(type: string, points: DataPoint[]): DailyRow[] {
  // Ein Tag darf pro Upsert nur einmal vorkommen.
  const byDate = new Map<string, DailyRow>();
  for (const p of points) {
    const d = dailies[type](p);
    if (d && !byDate.has(fromGDate(d.date))) byDate.set(fromGDate(d.date), { date: fromGDate(d.date), ...d.values });
  }
  return [...byDate.values()];
}

/** Letztes Segment von users/…/dataPoints/{id}; ohne Namen ersatzweise die Startzeit. */
const pointId = (p: DataPoint, startTime: string) => (p.dataPointName ?? p.name)?.split("/").pop() || `t${Date.parse(startTime)}`;

export function mapExercise(p: DataPoint, timeZone: string) {
  const e = p.exercise;
  if (!e) return null;
  const m = e.metricsSummary ?? {};
  const zones = m.heartRateZoneDurations ?? {};
  const type = e.exerciseType;
  return {
    id: pointId(p, e.interval.startTime),
    type,
    category: categorize(type),
    name: e.displayName || type,
    start_time: e.interval.startTime,
    end_time: e.interval.endTime,
    local_date: e.interval.civilStartTime ? fromGDate(e.interval.civilStartTime.date) : localDate(e.interval.startTime, timeZone),
    active_seconds: seconds(e.activeDuration),
    distance_m: milli(m.distanceMillimeters),
    calories_kcal: num(m.caloriesKcal),
    avg_hr: num(m.averageHeartRateBeatsPerMinute),
    steps: int(m.steps),
    elevation_m: milli(m.elevationGainMillimeters),
    active_zone_minutes: int(m.activeZoneMinutes),
    zone_light_s: seconds(zones.lightTime),
    zone_moderate_s: seconds(zones.moderateTime),
    zone_vigorous_s: seconds(zones.vigorousTime),
    zone_peak_s: seconds(zones.peakTime),
    swim_lengths: num(m.totalSwimLengths),
    pool_length_m: milli(e.exerciseMetadata?.poolLengthMillimeters),
  };
}

const STAGES = new Set<string>(["AWAKE", "LIGHT", "DEEP", "REM", "ASLEEP", "RESTLESS"] satisfies SleepStageType[]);

export function mapSleep(p: DataPoint, timeZone: string) {
  const s = p.sleep;
  if (!s) return null;
  const stages = (s.stages ?? [])
    .filter((x) => STAGES.has(x.type))
    .map((x) => ({ type: x.type as SleepStageType, start: x.startTime, end: x.endTime }))
    .sort((a, b) => Date.parse(a.start) - Date.parse(b.start));
  const summary = s.summary;
  const hasStages = s.type === "STAGES";
  const stageMinutes = (type: string) => {
    if (!hasStages || !summary?.stagesSummary?.length) return null;
    return int(summary.stagesSummary.find((x) => x.type === type)?.minutes) ?? 0;
  };
  return {
    id: pointId(p, s.interval.startTime),
    local_date: s.interval.civilEndTime ? fromGDate(s.interval.civilEndTime.date) : localDate(s.interval.endTime, timeZone),
    start_time: s.interval.startTime,
    end_time: s.interval.endTime,
    is_main: s.metadata?.mainSleep === true,
    is_nap: s.metadata?.nap === true,
    has_stages: hasStages,
    minutes_asleep: int(summary?.minutesAsleep),
    minutes_awake: int(summary?.minutesAwake),
    minutes_in_period: int(summary?.minutesInSleepPeriod),
    minutes_deep: stageMinutes("DEEP"),
    minutes_light: stageMinutes("LIGHT"),
    minutes_rem: stageMinutes("REM"),
    stages,
  };
}

export function mapHeartRate(points: RollupPoint[]) {
  return points.flatMap((p) => {
    const avg = num(p.heartRate?.beatsPerMinuteAvg);
    return p.startTime && avg !== null
      ? [{ time: p.startTime, avg, min: num(p.heartRate?.beatsPerMinuteMin), max: num(p.heartRate?.beatsPerMinuteMax) }]
      : [];
  });
}
