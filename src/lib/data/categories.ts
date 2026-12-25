import type { ActivityCategory } from "./types";

/** Zuordnung der offiziellen `Exercise.exerciseType`-Werte der Google Health API v4. */
const RUN = new Set([
  "RUNNING", "TREADMILL", "TRAIL_RUN", "TRACK_RUN", "INCLINE_RUN", "STROLLER_RUN",
  "ULTRA_RUNNING", "SKYRUNNING",
]);
const BIKE = new Set([
  "BIKING", "OUTDOOR_BIKE", "MOUNTAIN_BIKE", "STATIONARY_BIKE", "GRAVEL_BIKING", "ELECTRIC_BIKE",
  "TRACK_CYCLING", "CYCLOCROSS", "BIKEPACKING", "BMX", "SPINNING", "SOULCYCLE", "ASSAULT_BIKE",
  "HAND_CYCLING",
]);
const SWIM = new Set(["SWIMMING", "SWIMMING_POOL", "SWIMMING_OPEN_WATER"]);

export function categorize(type: string): ActivityCategory {
  if (RUN.has(type)) return "run";
  if (BIKE.has(type)) return "bike";
  if (SWIM.has(type)) return "swim";
  return "other";
}

export const CATEGORY_LABELS: Record<ActivityCategory, string> = {
  run: "Laufen",
  bike: "Velo",
  swim: "Schwimmen",
  other: "Andere",
};
