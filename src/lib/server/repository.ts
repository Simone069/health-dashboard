import "server-only";
import { EMPTY_PROFILE, parsePlan, type CoachData, type Focus } from "@/lib/coach/types";
import type {
  Activity,
  ConnectionInfo,
  ConnectionState,
  DailyMetrics,
  HealthRepository,
  HeartRateBucket,
  SleepSession,
  SyncIssue,
} from "@/lib/data/types";
import { DatabaseError, db, fetchAll, isMissingTable } from "./supabase";

/* Spaltennamen werden direkt in der Abfrage auf das Datenmodell abgebildet. */
const DAILY = `date, steps, distanceM:distance_m, caloriesKcal:calories_kcal,
  activeMinutesLight:active_minutes_light, activeMinutesModerate:active_minutes_moderate,
  activeMinutesVigorous:active_minutes_vigorous, activeZoneMinutes:active_zone_minutes,
  hrAvg:hr_avg, hrMin:hr_min, hrMax:hr_max, restingHr:resting_hr, hrvMs:hrv_ms, hrvDeepMs:hrv_deep_ms,
  respiratoryRate:respiratory_rate, spo2Avg:spo2_avg, skinTempC:skin_temp_c,
  skinTempBaselineC:skin_temp_baseline_c, vo2Max:vo2_max`;
const ACTIVITY = `id, type, category, name, startTime:start_time, endTime:end_time, localDate:local_date,
  activeSeconds:active_seconds, distanceM:distance_m, caloriesKcal:calories_kcal, avgHr:avg_hr, steps,
  elevationM:elevation_m, activeZoneMinutes:active_zone_minutes, zoneLightS:zone_light_s,
  zoneModerateS:zone_moderate_s, zoneVigorousS:zone_vigorous_s, zonePeakS:zone_peak_s,
  swimLengths:swim_lengths, poolLengthM:pool_length_m`;
const SLEEP = `id, localDate:local_date, startTime:start_time, endTime:end_time, isMain:is_main, isNap:is_nap,
  hasStages:has_stages, minutesAsleep:minutes_asleep, minutesAwake:minutes_awake,
  minutesInPeriod:minutes_in_period, minutesDeep:minutes_deep, minutesLight:minutes_light,
  minutesRem:minutes_rem, stages`;

/** Jede Abfrage ist auf `userId` eingeschränkt, weil der Secret Key RLS umgeht. */
export function supabaseRepository(userId: string): HealthRepository {
  return {
    daily: (from, to) =>
      fetchAll<DailyMetrics>("Tageswerte lesen", (a, b) =>
        db().from("daily_metrics").select(DAILY).eq("user_id", userId).gte("date", from).lte("date", to).order("date").range(a, b),
      ),
    activities: (from, to) =>
      fetchAll<Activity>("Aktivitäten lesen", (a, b) =>
        db().from("activities").select(ACTIVITY).eq("user_id", userId).gte("local_date", from).lte("local_date", to)
          .order("start_time", { ascending: false }).order("id").range(a, b),
      ),
    activity: async (id) => {
      const { data, error } = await db().from("activities").select(ACTIVITY).eq("user_id", userId).eq("id", id).maybeSingle();
      if (error) throw new DatabaseError("Aktivität lesen", error);
      return data as Activity | null;
    },
    sleep: (from, to) =>
      fetchAll<SleepSession>("Schlaf lesen", (a, b) =>
        db().from("sleep_sessions").select(SLEEP).eq("user_id", userId).gte("local_date", from).lte("local_date", to)
          .order("start_time", { ascending: false }).order("id").range(a, b),
      ),
    heartRate: (fromIso, toIso, windowSeconds) =>
      fetchAll<HeartRateBucket>("Herzfrequenz lesen", (a, b) =>
        db().from("heart_rate_buckets").select("time, avg, min, max").eq("user_id", userId).eq("window_seconds", windowSeconds)
          .gte("time", fromIso).lt("time", toIso).order("time").range(a, b),
      ),
    latestHeartRate: async () => {
      const { data, error } = await db().from("latest_heart_rate").select("bpm, measuredAt:measured_at").eq("user_id", userId).maybeSingle();
      if (error) throw new DatabaseError("Herzfrequenz lesen", error);
      return data;
    },
    connection: () => connectionInfo(userId),
    coach: async (from, to) => {
      try {
        return await coachData(userId, from, to);
      } catch (e) {
        if (isMissingTable(e)) return null;
        throw e;
      }
    },
  };
}

async function coachData(userId: string, from: string, to: string): Promise<CoachData> {
  const [profile, height, labels, weights] = await Promise.all([
    db().from("user_profiles").select("birth_date, sex, height_cm, weight_kg, activity_level, goal, week_plan").eq("user_id", userId).maybeSingle(),
    db().from("body_measurements").select("height_cm").eq("user_id", userId).not("height_cm", "is", null)
      .order("date", { ascending: false }).limit(1).maybeSingle(),
    fetchAll<{ activity_id: string; focus: Focus }>("Zuordnungen lesen", (a, b) =>
      db().from("activity_labels").select("activity_id, focus").eq("user_id", userId).order("activity_id").range(a, b),
    ),
    fetchAll<{ date: string; weightKg: number }>("Gewicht lesen", (a, b) =>
      db().from("body_measurements").select("date, weightKg:weight_kg").eq("user_id", userId).not("weight_kg", "is", null)
        .gte("date", from).lte("date", to).order("date").range(a, b),
    ),
  ]);
  if (profile.error) throw new DatabaseError("Profil lesen", profile.error);
  if (height.error) throw new DatabaseError("Grösse lesen", height.error);
  const p = profile.data;
  return {
    profile: p
      ? {
          birthDate: p.birth_date, sex: p.sex, heightCm: p.height_cm, weightKg: p.weight_kg,
          activityLevel: p.activity_level, goal: p.goal, plan: parsePlan(p.week_plan),
        }
      : EMPTY_PROFILE,
    labels: Object.fromEntries(labels.map((l) => [l.activity_id, l.focus])),
    weights,
    googleHeightCm: height.data?.height_cm ?? null,
  };
}

async function connectionInfo(userId: string): Promise<ConnectionInfo> {
  const [connection, run] = await Promise.all([
    db().from("google_connections").select("state, connected_at, refresh_token_expires_at, last_sync_at, last_error, scopes").eq("user_id", userId).maybeSingle(),
    db().from("sync_runs").select("status, trigger, started_at, finished_at, counts, issues").eq("user_id", userId)
      .order("started_at", { ascending: false }).limit(1).maybeSingle(),
  ]);
  if (connection.error) throw new DatabaseError("Verbindung lesen", connection.error);
  if (run.error) throw new DatabaseError("Synchronisation lesen", run.error);
  const c = connection.data;
  const r = run.data;
  return {
    state: (c?.state as ConnectionState | undefined) ?? "not_connected",
    connectedAt: c?.connected_at ?? null,
    accessExpiresAt: c?.refresh_token_expires_at ?? null,
    lastSyncAt: c?.last_sync_at ?? null,
    lastError: c?.last_error ?? null,
    scopes: c?.scopes ?? [],
    lastRun: r && {
      status: r.status,
      startedAt: r.started_at,
      finishedAt: r.finished_at,
      trigger: r.trigger,
      counts: r.counts as Record<string, number>,
      issues: r.issues as SyncIssue[],
    },
  };
}
