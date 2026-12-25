import { mean } from "@/lib/data/aggregate";
import type { DailyMetrics } from "@/lib/data/types";
import { addDays, diffDays } from "@/lib/dates";
import type { ActivityLevel, Goal, Profile, WeightPoint } from "./types";

const PAL: Record<ActivityLevel, number> = { low: 1.4, medium: 1.6, high: 1.8 };
const BURN_DAYS = 28;
const MIN_BURN_DAYS = 10;

export function ageOn(birthDate: string, today: string): number {
  return Number(today.slice(0, 4)) - Number(birthDate.slice(0, 4)) - (today.slice(5) < birthDate.slice(5) ? 1 : 0);
}

/** Ruheumsatz nach Mifflin-St Jeor. Ohne Angabe zum Geschlecht gilt die Mitte beider Formeln. */
export function restingEnergy(p: { weightKg: number; heightCm: number; age: number; sex: Profile["sex"] }): number {
  const offset = p.sex === "male" ? 5 : p.sex === "female" ? -161 : -78;
  return 10 * p.weightKg + 6.25 * p.heightCm - 5 * p.age + offset;
}

export type Burn = { kcal: number; days: number; training: number | null; rest: number | null };

/** Gemessener Tagesverbrauch der letzten 28 abgeschlossenen Tage. Nur Tage, an denen das Gerät Schritte erfasst hat. */
export function measuredBurn(daily: DailyMetrics[], trainingDays: Set<string>, today: string): Burn | null {
  const from = addDays(today, -BURN_DAYS);
  const days = daily.filter((d) => d.date >= from && d.date < today && d.caloriesKcal !== null && d.steps !== null);
  if (days.length < MIN_BURN_DAYS) return null;
  const group = (training: boolean) => {
    const rows = days.filter((d) => trainingDays.has(d.date) === training);
    return rows.length >= 3 ? mean(rows.map((d) => d.caloriesKcal)) : null;
  };
  return { kcal: mean(days.map((d) => d.caloriesKcal))!, days: days.length, training: group(true), rest: group(false) };
}

/** Gewichtsveränderung pro Woche (lineare Regression, letzte 28 Tage). Braucht 4 Messungen über mindestens 14 Tage. */
export function weightTrend(weights: WeightPoint[], today: string): number | null {
  const rows = weights.filter((w) => w.date > addDays(today, -28) && w.date <= today).sort((a, b) => a.date.localeCompare(b.date));
  if (rows.length < 4 || diffDays(rows[0].date, rows.at(-1)!.date) < 14) return null;
  const x = rows.map((r) => diffDays(rows[0].date, r.date));
  const mx = mean(x)!;
  const my = mean(rows.map((r) => r.weightKg))!;
  const slope = rows.reduce((a, r, i) => a + (x[i] - mx) * (r.weightKg - my), 0) / x.reduce((a, v) => a + (v - mx) ** 2, 0);
  return slope * 7;
}

export type Missing = "birthDate" | "heightCm" | "weightKg" | "burn";
export type Range = { min: number; max: number };
export type Nutrition =
  | { status: "missing"; missing: Missing[] }
  | { status: "minor" }
  | {
      status: "ok";
      goal: Goal;
      /** Ziel, das wirklich gerechnet wurde (Schutzregeln können es ändern) */
      applied: Goal;
      target: number;
      burn: number;
      source: "measured" | "formula";
      formula: number | null;
      resting: number;
      notes: string[];
      /** mindestens zwei Trainings pro Woche */
      trains: boolean;
      protein: Range;
      fat: Range;
      carbs: Range;
    };

const round = (v: number, step: number) => Math.round(v / step) * step;

export function nutritionPlan(p: Profile, measured: Burn | null, sessionsPerWeek: number, trend: number | null, today: string): Nutrition {
  if (p.birthDate && ageOn(p.birthDate, today) < 18) return { status: "minor" };
  const missing: Missing[] = (["birthDate", "heightCm", "weightKg"] as const).filter((k) => p[k] === null);
  if (!measured && !p.activityLevel) missing.push("burn");
  if (missing.length) return { status: "missing", missing };

  const weightKg = p.weightKg!;
  const metres = p.heightCm! / 100;
  const bmi = weightKg / metres ** 2;
  const resting = restingEnergy({ weightKg, heightCm: p.heightCm!, age: ageOn(p.birthDate!, today), sex: p.sex });
  const formula = p.activityLevel ? resting * PAL[p.activityLevel] : null;
  const burn = Math.max(measured?.kcal ?? formula!, resting);
  const notes: string[] = [];

  let applied = p.goal;
  if (applied === "lose" && bmi < 18.5) {
    applied = "maintain";
    notes.push("Dein Gewicht liegt im Verhältnis zur Grösse bereits im Untergewicht. Deshalb gibt es hier kein Kaloriendefizit. Sprich mit einer Ärztin oder einem Arzt, bevor du abnimmst.");
  }
  let target = burn;
  if (applied === "lose") {
    target = burn - Math.min(500, burn * 0.15);
    if (target < resting) {
      target = resting;
      notes.push("Das Ziel ist auf deinen Ruheumsatz begrenzt, tiefer rechnet die App nicht.");
    }
  }
  if (applied === "gain") target = burn + Math.min(300, burn * 0.1);
  target = applied === "lose" ? Math.ceil(target / 50) * 50 : round(target, 50);

  if (measured && formula && Math.abs(measured.kcal - formula) / formula > 0.2)
    notes.push(`Messung und Formel liegen mehr als 20 % auseinander (Formel: ${round(formula, 50)} kcal). Prüfe deine Angaben und achte auf den Gewichtsverlauf.`);
  if (trend !== null) {
    if (applied === "lose" && trend < -weightKg * 0.01) notes.push("Du nimmst schneller als 1 % pro Woche ab. Iss etwa 200 kcal mehr.");
    else if (applied === "lose" && trend > -0.1) notes.push("Dein Gewicht sinkt bisher nicht. Der Verbrauch ist vermutlich überschätzt.");
    else if (applied === "gain" && trend < 0.05) notes.push("Dein Gewicht steigt bisher nicht. Iss etwa 100 bis 200 kcal mehr.");
    else if (applied === "maintain" && Math.abs(trend) > weightKg * 0.005) notes.push(`Dein Gewicht ${trend > 0 ? "steigt" : "sinkt"} spürbar. Iss etwa 100 bis 200 kcal ${trend > 0 ? "weniger" : "mehr"}.`);
  }

  // Bei starkem Übergewicht würde Protein pro Kilogramm Körpergewicht zu hoch ausfallen.
  const reference = bmi >= 30 ? 25 * metres ** 2 : weightKg;
  const trains = sessionsPerWeek >= 2;
  const perKg = trains ? { min: 1.4, max: 2 } : { min: 0.83, max: 1.4 };
  const protein = { min: round(reference * perKg.min, 5), max: round(reference * perKg.max, 5) };
  const fat = { min: round((target * 0.2) / 9, 5), max: round((target * 0.35) / 9, 5) };
  const rest = (proteinG: number, fatG: number) => Math.max(0, round((target - proteinG * 4 - fatG * 9) / 4, 5));
  return {
    status: "ok", goal: p.goal, applied, target, burn, source: measured ? "measured" : "formula", formula, resting, notes, trains, protein, fat,
    carbs: { min: rest(protein.max, fat.max), max: rest(protein.min, fat.min) },
  };
}
