import type { CoachData } from "@/lib/coach/types";

/** Internes Datenmodell. `null` heisst immer: Google hat keinen Wert geliefert. */

export type DailyMetrics = {
  date: string; // YYYY-MM-DD, lokales Datum
  steps: number | null;
  distanceM: number | null;
  caloriesKcal: number | null;
  activeMinutesLight: number | null;
  activeMinutesModerate: number | null;
  activeMinutesVigorous: number | null;
  activeZoneMinutes: number | null;
  hrAvg: number | null;
  hrMin: number | null;
  hrMax: number | null;
  restingHr: number | null;
  hrvMs: number | null;
  hrvDeepMs: number | null;
  respiratoryRate: number | null;
  spo2Avg: number | null;
  skinTempC: number | null;
  skinTempBaselineC: number | null;
  vo2Max: number | null;
};

export type ActivityCategory = "run" | "bike" | "swim" | "other";

export type Activity = {
  id: string;
  type: string;
  category: ActivityCategory;
  name: string;
  startTime: string;
  endTime: string;
  localDate: string;
  activeSeconds: number | null;
  distanceM: number | null;
  caloriesKcal: number | null;
  avgHr: number | null;
  steps: number | null;
  elevationM: number | null;
  activeZoneMinutes: number | null;
  zoneLightS: number | null;
  zoneModerateS: number | null;
  zoneVigorousS: number | null;
  zonePeakS: number | null;
  swimLengths: number | null;
  poolLengthM: number | null;
};

export type SleepStageType = "AWAKE" | "LIGHT" | "DEEP" | "REM" | "ASLEEP" | "RESTLESS";

export type SleepStage = { type: SleepStageType; start: string; end: string };

export type SleepSession = {
  id: string;
  /** Datum des Aufwachens */
  localDate: string;
  startTime: string;
  endTime: string;
  isMain: boolean;
  isNap: boolean;
  /** CLASSIC-Schlaf hat keine Phasen (nur asleep/restless/awake). */
  hasStages: boolean;
  minutesAsleep: number | null;
  minutesAwake: number | null;
  minutesInPeriod: number | null;
  minutesDeep: number | null;
  minutesLight: number | null;
  minutesRem: number | null;
  stages: SleepStage[];
};

export type HeartRateBucket = {
  time: string;
  avg: number;
  min: number | null;
  max: number | null;
};

export type LatestHeartRate = { bpm: number; measuredAt: string };

export type ConnectionState =
  | "not_connected"
  | "connected"
  | "reauth_required"
  | "account_not_linked"
  | "api_disabled"
  | "missing_scope"
  | "error";

export type SyncIssue = { step: string; code: string; message: string };

export type ConnectionInfo = {
  state: ConnectionState;
  connectedAt: string | null;
  /** gesetzt, wenn Google den Zugriff befristet hat */
  accessExpiresAt: string | null;
  lastSyncAt: string | null;
  lastError: string | null;
  scopes: string[];
  lastRun: {
    status: "running" | "success" | "partial" | "failed";
    startedAt: string;
    finishedAt: string | null;
    trigger: string;
    counts: Record<string, number>;
    issues: SyncIssue[];
  } | null;
};

/** Gleiche Schnittstelle für Beispieldaten und Supabase. Datumsgrenzen sind inklusiv. */
export interface HealthRepository {
  daily(from: string, to: string): Promise<DailyMetrics[]>;
  activities(from: string, to: string): Promise<Activity[]>;
  activity(id: string): Promise<Activity | null>;
  sleep(from: string, to: string): Promise<SleepSession[]>;
  /** Buckets mit Startzeit in [fromIso, toIso) */
  heartRate(fromIso: string, toIso: string, windowSeconds: 60 | 300): Promise<HeartRateBucket[]>;
  latestHeartRate(): Promise<LatestHeartRate | null>;
  connection(): Promise<ConnectionInfo>;
  /** Profil, Trainingszuordnung und Gewicht. `null`: Die Tabellen fehlen noch in Supabase. */
  coach(from: string, to: string): Promise<CoachData | null>;
}

export const EMPTY_DAY: Omit<DailyMetrics, "date"> = {
  steps: null,
  distanceM: null,
  caloriesKcal: null,
  activeMinutesLight: null,
  activeMinutesModerate: null,
  activeMinutesVigorous: null,
  activeZoneMinutes: null,
  hrAvg: null,
  hrMin: null,
  hrMax: null,
  restingHr: null,
  hrvMs: null,
  hrvDeepMs: null,
  respiratoryRate: null,
  spo2Avg: null,
  skinTempC: null,
  skinTempBaselineC: null,
  vo2Max: null,
};
