import "server-only";
import type { ConnectionState, SyncIssue } from "@/lib/data/types";
import { addDays, localDate, startOfDay } from "@/lib/dates";
import { appTimeZone } from "@/lib/server/config";
import { DatabaseError, db, fetchAll, isMissingTable, upsertAll } from "@/lib/server/supabase";
import { describeError, loadConnection, tokenProvider, updateConnection } from "./connection";
import { healthClient, type HealthClient } from "./health-client";
import { DAILY_TYPES, mapDaily, mapDailyRollup, mapExercise, mapFocusNotes, mapHeartRate, mapSleep, mapWeight, ROLLUP_TYPES } from "./mapping";
import { HEALTH_SCOPES } from "./oauth";

/** Beim ersten Mal wird ein Jahr geladen, danach nur noch neue Tage. */
const BACKFILL_DAYS = 365;
/** Geräte synchronisieren verspätet, deshalb werden die letzten Tage jedes Mal neu geladen. */
const OVERLAP_DAYS = 3;
/** Tagesverlauf der Herzfrequenz; Rollups erlauben höchstens 14 Tage pro Anfrage. */
const HEART_RATE_DAYS = 13;
const TIME_BUDGET_MS = 240_000;
const STALE_RUN_MS = 10 * 60_000;

export type SyncTrigger = "manual" | "visit" | "cron";
export type SyncResult =
  | { status: "already_running" | "not_connected" }
  | { status: "success" | "partial" | "failed"; state: ConnectionState; counts: Record<string, number>; issues: SyncIssue[] };

type Ctx = { userId: string; client: HealthClient; from: string; today: string; timeZone: string; deadline: number };
type Step = { key: string; label: string; scope: string; run: (c: Ctx) => Promise<number> };

const { activity, metrics, sleep } = HEALTH_SCOPES;
const ROLLUP_LABELS: Record<string, [string, string]> = {
  steps: ["Schritte", activity],
  distance: ["Distanz", activity],
  "total-calories": ["Kalorien", activity],
  "active-minutes": ["Aktive Minuten", activity],
  "active-zone-minutes": ["Aktivzonenminuten", activity],
  "heart-rate": ["Herzfrequenz pro Tag", metrics],
};
const DAILY_LABELS: Record<string, [string, string]> = {
  "daily-resting-heart-rate": ["Ruhepuls", metrics],
  "daily-heart-rate-variability": ["HRV", metrics],
  "daily-respiratory-rate": ["Atemfrequenz", metrics],
  "daily-oxygen-saturation": ["Sauerstoffsättigung", metrics],
  "daily-sleep-temperature-derivations": ["Hauttemperatur", metrics],
  "daily-vo2-max": ["VO₂max", activity],
};

const saveDaily = async (userId: string, rows: object[]) => {
  const updated_at = new Date().toISOString();
  await upsertAll("daily_metrics", rows.map((r) => ({ ...r, user_id: userId, updated_at })), "user_id,date");
  return rows.length;
};

/** Speichert den Zeitraum und entfernt Einträge, die es bei Google nicht mehr gibt. */
async function replaceSessions(table: "activities" | "sleep_sessions", c: Ctx, rows: { id: string }[]) {
  const unique = [...new Map(rows.map((r) => [r.id, r])).values()];
  await upsertAll(table, unique.map((r) => ({ ...r, user_id: c.userId })), "user_id,id");
  const stored = await fetchAll<{ id: string }>(`${table} abgleichen`, (a, b) =>
    db().from(table).select("id").eq("user_id", c.userId).gte("local_date", c.from).order("id").range(a, b),
  );
  const keep = new Set(unique.map((r) => r.id));
  const gone = stored.map((r) => r.id).filter((id) => !keep.has(id));
  for (let i = 0; i < gone.length; i += 100) {
    const { error } = await db().from(table).delete().eq("user_id", c.userId).in("id", gone.slice(i, i + 100));
    if (error) throw new DatabaseError(`${table} bereinigen`, error);
  }
  return unique.length;
}

const saveBuckets = async (userId: string, windowSeconds: number, buckets: ReturnType<typeof mapHeartRate>) => {
  await upsertAll("heart_rate_buckets", buckets.map((b) => ({ ...b, user_id: userId, window_seconds: windowSeconds })), "user_id,window_seconds,time");
  return buckets.length;
};

const isPresent = <T>(v: T | null): v is T => v !== null;

const STEPS: Step[] = [
  {
    key: "latest-heart-rate",
    label: "Aktuelle Herzfrequenz",
    scope: metrics,
    run: async (c) => {
      const since = new Date(Date.now() - 86_400_000).toISOString();
      const points = await c.client.newest("heart-rate", `heart_rate.sample_time.physical_time >= "${since}"`, 50);
      const latest = points
        .flatMap((p) => (p.heartRate ? [{ bpm: Number(p.heartRate.beatsPerMinute), measured_at: p.heartRate.sampleTime.physicalTime }] : []))
        .sort((a, b) => Date.parse(b.measured_at) - Date.parse(a.measured_at))[0];
      if (!latest) return 0;
      await upsertAll("latest_heart_rate", [{ user_id: c.userId, ...latest }], "user_id");
      return 1;
    },
  },
  ...ROLLUP_TYPES.map((type): Step => ({
    key: type,
    label: ROLLUP_LABELS[type][0],
    scope: ROLLUP_LABELS[type][1],
    run: async (c) => saveDaily(c.userId, mapDailyRollup(type, await c.client.dailyRollUp(type, c.from, c.today))),
  })),
  ...DAILY_TYPES.map((type): Step => ({
    key: type,
    label: DAILY_LABELS[type][0],
    scope: DAILY_LABELS[type][1],
    run: async (c) =>
      saveDaily(c.userId, mapDaily(type, await c.client.reconcile(type, `${type.replaceAll("-", "_")}.date >= "${c.from}"`))),
  })),
  {
    key: "sleep",
    label: "Schlaf",
    scope: sleep,
    run: async (c) => {
      const points = await c.client.reconcile("sleep", `sleep.interval.civil_end_time >= "${c.from}"`, 25);
      return replaceSessions("sleep_sessions", c, points.map((p) => mapSleep(p, c.timeZone)).filter(isPresent));
    },
  },
  {
    key: "exercise",
    label: "Aktivitäten",
    scope: activity,
    run: async (c) => {
      const points = await c.client.reconcile("exercise", `exercise.interval.civil_start_time >= "${c.from}"`, 25);
      const count = await replaceSessions("activities", c, points.map((p) => mapExercise(p, c.timeZone)).filter(isPresent));
      const notes = mapFocusNotes(points).map((n) => ({ ...n, user_id: c.userId }));
      if (notes.length) {
        // Eine eigene Zuordnung im Dashboard hat Vorrang vor der Notiz.
        const { error } = await db().from("activity_labels").upsert(notes, { onConflict: "user_id,activity_id", ignoreDuplicates: true });
        const failure = error && new DatabaseError("Zuordnung speichern", error);
        if (failure && !isMissingTable(failure)) throw failure;
      }
      return count;
    },
  },
  {
    key: "weight",
    label: "Gewicht",
    scope: metrics,
    run: async (c) => {
      const rows = mapWeight(await c.client.dailyRollUp("weight", c.from, c.today));
      await upsertAll("body_measurements", rows.map((r) => ({ ...r, user_id: c.userId })), "user_id,date");
      return rows.length;
    },
  },
  {
    key: "height",
    label: "Körpergrösse",
    scope: metrics,
    run: async (c) => {
      const [point] = await c.client.newest("height", 'height.sample_time.physical_time >= "2000-01-01T00:00:00Z"', 1);
      const mm = Number(point?.height?.heightMillimeters);
      if (!mm) return 0;
      const date = localDate(point.height!.sampleTime.physicalTime, c.timeZone);
      await upsertAll("body_measurements", [{ user_id: c.userId, date, height_cm: mm / 10 }], "user_id,date");
      return 1;
    },
  },
  {
    key: "heart-rate-day",
    label: "Herzfrequenzverlauf",
    scope: metrics,
    run: async (c) => {
      const earliest = addDays(c.today, -HEART_RATE_DAYS);
      const from = startOfDay(c.from > earliest ? c.from : earliest, c.timeZone).toISOString();
      return saveBuckets(c.userId, 300, mapHeartRate(await c.client.rollUp("heart-rate", from, new Date().toISOString(), 300)));
    },
  },
  {
    key: "heart-rate-activities",
    label: "Herzfrequenz der Aktivitäten",
    scope: metrics,
    run: async (c) => {
      const pending = await fetchAll<{ id: string; start_time: string; end_time: string }>("Aktivitäten lesen", (a, b) =>
        db().from("activities").select("id, start_time, end_time").eq("user_id", c.userId).eq("hr_synced", false)
          .order("start_time", { ascending: false }).order("id").range(a, b),
      );
      let count = 0;
      for (const a of pending) {
        if (Date.now() > c.deadline) break; // Rest folgt bei der nächsten Synchronisation
        if (Date.parse(a.end_time) <= Date.parse(a.start_time)) continue;
        count += await saveBuckets(c.userId, 60, mapHeartRate(await c.client.rollUp("heart-rate", a.start_time, a.end_time, 60)));
        // Bei frischen Aktivitäten können noch Messwerte nachkommen.
        if (Date.now() - Date.parse(a.end_time) > 86_400_000) {
          const { error } = await db().from("activities").update({ hr_synced: true }).eq("user_id", c.userId).eq("id", a.id);
          if (error) throw new DatabaseError("Aktivität aktualisieren", error);
        }
      }
      return count;
    },
  },
];

async function startRun(userId: string, trigger: SyncTrigger): Promise<string | null> {
  const stale = await db()
    .from("sync_runs")
    .update({
      status: "failed",
      finished_at: new Date().toISOString(),
      issues: [{ step: "Synchronisation", code: "TIMEOUT", message: "Der Lauf wurde abgebrochen, bevor er fertig war." }],
    })
    .eq("user_id", userId)
    .eq("status", "running")
    .lt("started_at", new Date(Date.now() - STALE_RUN_MS).toISOString());
  if (stale.error) throw new DatabaseError("Alte Läufe schliessen", stale.error);
  const { data, error } = await db().from("sync_runs").insert({ user_id: userId, trigger }).select("id").single();
  if (error?.code === "23505") return null; // Es läuft bereits eine Synchronisation.
  if (error) throw new DatabaseError("Lauf starten", error);
  return data.id;
}

export async function syncUser(userId: string, trigger: SyncTrigger): Promise<SyncResult> {
  const connection = await loadConnection(userId);
  if (!connection) return { status: "not_connected" };
  const runId = await startRun(userId, trigger);
  if (!runId) return { status: "already_running" };

  const deadline = Date.now() + TIME_BUDGET_MS;
  const timeZone = appTimeZone();
  const today = localDate(new Date(), timeZone);
  const client = healthClient(tokenProvider(connection));
  const cursors = { ...connection.cursors };
  const counts: Record<string, number> = {};
  const issues: SyncIssue[] = [];
  let state: ConnectionState = "connected";
  let lastError: string | null = null;
  let succeeded = 0;

  const fail = (step: string, e: unknown) => {
    const d = describeError(e);
    if (d.code === "INTERNAL" || d.code === "DATABASE") console.error(`[sync] ${step}`, e);
    issues.push({ step, code: d.code, message: d.message });
    return d;
  };

  try {
    await client.identity();
    for (const step of STEPS) {
      if (Date.now() > deadline) {
        issues.push({ step: step.label, code: "TIME_LIMIT", message: "Zeitlimit erreicht, folgt bei der nächsten Synchronisation." });
        continue;
      }
      if (!connection.scopes.includes(step.scope)) {
        issues.push({ step: step.label, code: "MISSING_SCOPE", message: "Du hast diese Berechtigung bei Google nicht erteilt." });
        state = "missing_scope";
        continue;
      }
      const first = addDays(today, -BACKFILL_DAYS);
      const resume = cursors[step.key] ? addDays(cursors[step.key], -OVERLAP_DAYS) : first;
      try {
        counts[step.key] = await step.run({ userId, client, from: resume > first ? resume : first, today, timeZone, deadline });
        cursors[step.key] = today;
        succeeded++;
      } catch (e) {
        const d = fail(step.label, e);
        if (d.fatal) {
          state = d.state;
          lastError = d.message;
          break;
        }
        if (d.state === "missing_scope") state = "missing_scope";
      }
    }
  } catch (e) {
    const d = fail("Verbindung", e);
    state = d.state;
    lastError = d.message;
  }

  const status = !issues.length ? "success" : succeeded ? "partial" : "failed";
  if (status === "failed" && state === "connected") state = "error";
  // Einzelne fehlende Werte stehen im Protokoll des Laufs und stören nicht die ganze Oberfläche.
  if (state !== "connected") lastError ??= issues.find((i) => i.code !== "TIME_LIMIT")?.message ?? null;

  // Beides getrennt schreiben: Der Lauf darf nie auf "running" hängen bleiben.
  const run = await db().from("sync_runs").update({ status, finished_at: new Date().toISOString(), counts, issues }).eq("id", runId);
  if (run.error) console.error("[sync] Lauf abschliessen", run.error.message);
  await updateConnection(userId, {
    state,
    last_error: lastError,
    cursors,
    ...(succeeded && { last_sync_at: new Date().toISOString() }),
  });
  return { status, state, counts, issues };
}
