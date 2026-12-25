export const FOCUSES = ["push", "pull", "legs", "upper", "lower", "full", "run", "bike", "swim", "cardio", "mobility"] as const;
export type Focus = (typeof FOCUSES)[number];
export const STRENGTH_FOCUSES = ["push", "pull", "legs", "upper", "lower", "full"] as const satisfies readonly Focus[];
export type PlanDay = Focus | "rest";

export const FOCUS_LABELS: Record<PlanDay, string> = {
  push: "Push",
  pull: "Pull",
  legs: "Beine",
  upper: "Oberkörper",
  lower: "Unterkörper",
  full: "Ganzkörper",
  run: "Laufen",
  bike: "Velo",
  swim: "Schwimmen",
  cardio: "Ausdauer",
  mobility: "Mobilität",
  rest: "Ruhetag",
};

export const WEEKDAYS = ["Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag", "Sonntag"];

export type Sex = "female" | "male";
export type ActivityLevel = "low" | "medium" | "high";
export type Goal = "lose" | "maintain" | "gain";

/** Angaben der Person. Google liefert davon höchstens Gewicht und Grösse. */
export type Profile = {
  birthDate: string | null;
  sex: Sex | null;
  heightCm: number | null;
  weightKg: number | null;
  activityLevel: ActivityLevel | null;
  goal: Goal;
  /** Wochenplan ab Montag, immer 7 Einträge */
  plan: PlanDay[] | null;
};

export const EMPTY_PROFILE: Profile = {
  birthDate: null,
  sex: null,
  heightCm: null,
  weightKg: null,
  activityLevel: null,
  goal: "maintain",
  plan: null,
};

export type WeightPoint = { date: string; weightKg: number };
/** Aktivitäts-ID → Schwerpunkt einer Krafteinheit */
export type FocusLabels = Record<string, Focus>;
export type CoachData = { profile: Profile; labels: FocusLabels; weights: WeightPoint[]; googleHeightCm: number | null };

export function parsePlan(value: unknown): PlanDay[] | null {
  return Array.isArray(value) && value.length === 7 && value.every((v) => v === "rest" || (FOCUSES as readonly unknown[]).includes(v))
    ? (value as PlanDay[])
    : null;
}
