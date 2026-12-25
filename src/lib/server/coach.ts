import "server-only";
import { cache } from "react";
import { measuredBurn, nutritionPlan, weightTrend } from "@/lib/coach/nutrition";
import { adviseToday, detectSplit, muscleStatus, readiness, SPLIT_DAYS, toSessions } from "@/lib/coach/training";
import { EMPTY_PROFILE } from "@/lib/coach/types";
import { mainSleepByDate } from "@/lib/data/aggregate";
import { addDays, diffDays, weekStart } from "@/lib/dates";
import { getContext } from "./context";

/** Alle Grundlagen für Training, Ernährung und die Karte «Heute», einmal pro Anfrage berechnet. */
export const getCoach = cache(async () => {
  const { repo, today } = await getContext();
  const from = addDays(today, -42);
  const [daily, sleep, activities, stored] = await Promise.all([
    repo.daily(from, today),
    repo.sleep(addDays(today, -1), today),
    repo.activities(from, today),
    repo.coach(addDays(today, -90), today),
  ]);
  const sessions = toSessions(activities, stored?.labels ?? {});
  const split = detectSplit(sessions, today);
  const muscles = muscleStatus(sessions, today);
  const ready = readiness(daily, mainSleepByDate(sleep), sessions, today);

  const weights = stored?.weights ?? [];
  const latestWeight = weights.at(-1) ?? null;
  const own = stored?.profile ?? EMPTY_PROFILE;
  // Eine Messung aus Google Health ist aktueller als die einmal eingetragene Angabe.
  const profile = { ...own, weightKg: latestWeight?.weightKg ?? own.weightKg, heightCm: own.heightCm ?? stored?.googleHeightCm ?? null };
  const planned = profile.plan?.[diffDays(weekStart(today), today)] ?? null;
  const doneToday = sessions.filter((s) => s.activity.localDate === today);

  const trainingDays = new Set(sessions.filter((s) => s.kind !== "mobility").map((s) => s.activity.localDate));
  const burn = measuredBurn(daily, trainingDays, today);
  const trend = weightTrend(weights, today);
  const perWeek = sessions.filter((s) => s.activity.localDate >= addDays(today, -SPLIT_DAYS) && s.activity.localDate < today).length / (SPLIT_DAYS / 7);

  return {
    /** false: Die zweite Supabase-Migration fehlt noch. */
    available: stored !== null,
    own,
    profile,
    sessions,
    split,
    muscles,
    readiness: ready,
    planned,
    advice: adviseToday(ready, planned, muscles, doneToday),
    weights,
    latestWeight,
    burn,
    trend,
    nutrition: nutritionPlan(profile, burn, perWeek, trend, today),
  };
});
