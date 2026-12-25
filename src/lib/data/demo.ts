import type { CoachData, Focus } from "@/lib/coach/types";
import { addDays, eachDay, localDate, startOfDay } from "@/lib/dates";
import type {
  Activity,
  ActivityCategory,
  ConnectionInfo,
  DailyMetrics,
  HealthRepository,
  HeartRateBucket,
  SleepSession,
  SleepStage,
  SleepStageType,
} from "./types";

/**
 * Beispieldaten. Werden ausschliesslich bei DEMO_MODE=true verwendet und in der
 * Oberfläche durchgehend als solche gekennzeichnet. Deterministisch pro Datum.
 */

function rng(seed: string) {
  let h = 2166136261;
  for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => {
    h = (h + 0x6d2b79f5) | 0;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const dayIndex = (date: string) => Math.round(Date.parse(`${date}T00:00:00Z`) / 86_400_000);

/** Einzelne Tage ohne getragenes Gerät, damit auch der Leerzustand sichtbar ist. */
const notWorn = (date: string) => dayIndex(date) % 23 === 7;

type DemoSession = { category: ActivityCategory; type: string; name: string };
const strength: DemoSession = { category: "other", type: "STRENGTH_TRAINING", name: "Krafttraining" };
/** Schlüssel: Tage seit dem 1.1.1970 modulo 7, also 4 = Montag */
const PLAN: Record<number, DemoSession | undefined> = {
  4: strength,
  5: { category: "run", type: "RUNNING", name: "Lauf" },
  6: strength,
  0: { category: "swim", type: "SWIMMING_POOL", name: "Schwimmen" },
  1: strength,
  2: { category: "bike", type: "OUTDOOR_BIKE", name: "Velofahrt" },
};
const DEMO_FOCUS: Record<number, Focus | undefined> = { 4: "push", 6: "pull", 1: "legs" };

export function demoRepository(timeZone: string, now = new Date()): HealthRepository {
  const today = localDate(now, timeZone);
  const elapsed = (now.getTime() - startOfDay(today, timeZone).getTime()) / 86_400_000;

  const dailyFor = (date: string): DailyMetrics => {
    const r = rng(date);
    const i = dayIndex(date);
    const wave = Math.sin(i / 9) + 0.5 * Math.sin(i / 31);
    const share = date === today ? Math.min(1, Math.max(0, (elapsed - 0.27) / 0.65)) : 1;
    const steps = (6200 + r() * 6400 + (PLAN[i % 7] ? 1800 : 0)) * share;
    return {
      date,
      steps: Math.round(steps),
      distanceM: Math.round(steps * 0.76),
      caloriesKcal: Math.round((1750 + steps * 0.07) * (date === today ? elapsed : 1)),
      activeMinutesLight: Math.round((120 + r() * 90) * share),
      activeMinutesModerate: Math.round((18 + r() * 26) * share),
      activeMinutesVigorous: Math.round(r() * 32 * share),
      activeZoneMinutes: Math.round((22 + r() * 48) * share),
      hrAvg: Math.round(70 + r() * 8),
      hrMin: Math.round(47 + r() * 4),
      hrMax: Math.round(138 + r() * 38),
      restingHr: Math.round(55 - wave * 2 + r() * 2.5),
      hrvMs: Math.round((49 + wave * 6 + r() * 11) * 10) / 10,
      hrvDeepMs: Math.round((53 + wave * 6 + r() * 11) * 10) / 10,
      respiratoryRate: Math.round((14.2 + r() * 1.2) * 10) / 10,
      spo2Avg: Math.round((95.4 + r() * 1.9) * 10) / 10,
      skinTempC: Math.round((33.9 + (r() - 0.5) * 0.9) * 100) / 100,
      skinTempBaselineC: 33.9,
      vo2Max: Math.round((47.5 + i * 0.004 - 82.4 + r() * 0.5) * 10) / 10,
    };
  };

  const activityFor = (date: string): Activity | null => {
    const plan = PLAN[dayIndex(date) % 7];
    if (!plan || notWorn(date)) return null;
    const r = rng(`a${date}`);
    if (r() < 0.12) return null;
    const minutes = Math.round(
      plan.category === "bike" ? 70 + r() * 75 : plan.category === "swim" ? 32 + r() * 20 : plan === strength ? 55 + r() * 20 : 34 + r() * 34,
    );
    const start = new Date(startOfDay(date, timeZone).getTime() + (9 + r() * 1.5) * 3_600_000);
    const end = new Date(start.getTime() + minutes * 60_000);
    if (end > now) return null;
    const seconds = minutes * 60;
    const speed = plan.category === "bike" ? 7.1 + r() : plan.category === "swim" ? 0.78 + r() * 0.1 : 2.95 + r() * 0.4;
    const lengths = plan.category === "swim" ? Math.round((seconds * speed) / 25) : null;
    const zones = [0.14, 0.46, 0.33, 0.07].map((z) => Math.round(z * seconds));
    return {
      id: `demo-${date}`,
      ...plan,
      startTime: start.toISOString(),
      endTime: end.toISOString(),
      localDate: date,
      activeSeconds: seconds,
      distanceM: plan === strength ? null : lengths ? lengths * 25 : Math.round(seconds * speed),
      caloriesKcal: Math.round(minutes * (plan === strength ? 6 : plan.category === "bike" ? 9 : 11)),
      avgHr: Math.round((plan === strength ? 112 : plan.category === "bike" ? 132 : plan.category === "swim" ? 136 : 148) + r() * 8),
      steps: plan.category === "run" ? Math.round(minutes * 166) : null,
      elevationM: plan.category === "bike" ? Math.round(180 + r() * 420) : plan.category === "run" ? Math.round(30 + r() * 90) : null,
      activeZoneMinutes: Math.round(minutes * 1.2),
      zoneLightS: zones[0],
      zoneModerateS: zones[1],
      zoneVigorousS: zones[2],
      zonePeakS: zones[3],
      swimLengths: lengths,
      poolLengthM: lengths ? 25 : null,
    };
  };

  const sleepFor = (date: string): SleepSession | null => {
    if (notWorn(date)) return null;
    const r = rng(`s${date}`);
    let t = startOfDay(date, timeZone).getTime() - (0.4 + r() * 1.3) * 3_600_000;
    const start = t;
    const stages: SleepStage[] = [];
    const push = (type: SleepStageType, minutes: number) => {
      const end = t + Math.round(minutes) * 60_000;
      stages.push({ type, start: new Date(t).toISOString(), end: new Date(end).toISOString() });
      t = end;
    };
    push("AWAKE", 4 + r() * 8);
    const cycles = r() > 0.72 ? 4 : 5;
    for (let c = 0; c < cycles; c++) {
      push("LIGHT", 20 + r() * 22);
      if (c < 4) push("DEEP", Math.max(6, 34 - c * 10 + r() * 8));
      push("LIGHT", 12 + r() * 16);
      push("REM", 8 + c * 6 + r() * 8);
      if (r() > 0.35) push("AWAKE", 2 + r() * 7);
    }
    if (t > now.getTime()) return null;
    const total = (type: SleepStageType) =>
      Math.round(
        stages.filter((s) => s.type === type).reduce((a, s) => a + Date.parse(s.end) - Date.parse(s.start), 0) / 60_000,
      );
    const [deep, light, rem, awake] = [total("DEEP"), total("LIGHT"), total("REM"), total("AWAKE")];
    return {
      id: `demo-sleep-${date}`,
      localDate: date,
      startTime: new Date(start).toISOString(),
      endTime: new Date(t).toISOString(),
      isMain: true,
      isNap: false,
      hasStages: true,
      minutesAsleep: deep + light + rem,
      minutesAwake: awake,
      minutesInPeriod: deep + light + rem + awake,
      minutesDeep: deep,
      minutesLight: light,
      minutesRem: rem,
      stages,
    };
  };

  const bpmAt = (ms: number): number | null => {
    const date = localDate(new Date(ms), timeZone);
    if (notWorn(date) || ms > now.getTime() - 4 * 60_000) return null;
    const hour = (ms - startOfDay(date, timeZone).getTime()) / 3_600_000;
    const noise = rng(String(Math.floor(ms / 60_000)))() - 0.5;
    const activity = activityFor(date);
    if (activity) {
      const from = Date.parse(activity.startTime);
      const to = Date.parse(activity.endTime);
      if (ms >= from && ms < to) {
        const p = (ms - from) / (to - from);
        const base = activity.avgHr ?? 140;
        return base - 42 * Math.exp(-p * 16) + 9 * Math.sin(p * 19) + 8 * p + noise * 5;
      }
    }
    const awake = hour > 7 && hour < 22.8;
    return awake ? 74 + 7 * Math.sin(hour * 1.3) + 5 * Math.sin(hour * 3.1) + noise * 9 : 53 + 3 * Math.sin(hour * 2) + noise * 4;
  };

  const range = (from: string, to: string) => eachDay(from, to < today ? to : today);

  return {
    daily: async (from, to) => range(from, to).filter((d) => !notWorn(d)).map(dailyFor),
    activities: async (from, to) =>
      range(from, to).map(activityFor).filter((a): a is Activity => a !== null).reverse(),
    activity: async (id) => {
      const date = id.replace("demo-", "");
      return /^\d{4}-\d{2}-\d{2}$/.test(date) && date <= today ? activityFor(date) : null;
    },
    sleep: async (from, to) =>
      range(from, to).map(sleepFor).filter((s): s is SleepSession => s !== null).reverse(),
    heartRate: async (fromIso, toIso, windowSeconds) => {
      const rows: HeartRateBucket[] = [];
      for (let t = Date.parse(fromIso); t < Date.parse(toIso); t += windowSeconds * 1000) {
        const v = bpmAt(t);
        if (v !== null)
          rows.push({
            time: new Date(t).toISOString(),
            avg: Math.round(v),
            min: Math.round(v - 4),
            max: Math.round(v + 5),
          });
      }
      return rows;
    },
    latestHeartRate: async () => {
      for (let m = 5; m < 1500; m++) {
        const t = now.getTime() - m * 60_000;
        const v = bpmAt(t);
        if (v !== null) return { bpm: Math.round(v), measuredAt: new Date(t).toISOString() };
      }
      return null;
    },
    coach: async (from, to): Promise<CoachData> => ({
      profile: {
        birthDate: "1994-05-14", sex: null, heightCm: 178, weightKg: 75, activityLevel: "medium", goal: "gain",
        plan: ["push", "run", "pull", "swim", "legs", "bike", "rest"],
      },
      // Die beiden neuesten Einheiten bleiben offen, damit die Zuordnung sichtbar ist.
      labels: Object.fromEntries(
        range(addDays(today, -60), addDays(today, -4)).flatMap((d) => {
          const focus = DEMO_FOCUS[dayIndex(d) % 7];
          return focus ? [[`demo-${d}`, focus]] : [];
        }),
      ),
      weights: range(from, to).filter((d) => dayIndex(d) % 3 === 0).map((date) => ({
        date,
        weightKg: Math.round((75.2 + (dayIndex(date) - dayIndex(today)) * 0.018 + rng(`w${date}`)() * 0.7) * 10) / 10,
      })),
      googleHeightCm: 178,
    }),
    connection: async (): Promise<ConnectionInfo> => ({
      state: "not_connected",
      connectedAt: null,
      accessExpiresAt: null,
      lastSyncAt: null,
      lastError: null,
      scopes: [],
      lastRun: null,
    }),
  };
}

