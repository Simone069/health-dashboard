import { describe, expect, it } from "vitest";
import { ageOn, measuredBurn, nutritionPlan, restingEnergy, weightTrend } from "@/lib/coach/nutrition";
import { adviseToday, detectSplit, focusFromNotes, kindOf, muscleStatus, PRESETS, readiness, reviewPlan, toSessions } from "@/lib/coach/training";
import { EMPTY_PROFILE, parsePlan, type Focus, type Profile } from "@/lib/coach/types";
import { EMPTY_DAY, type Activity, type DailyMetrics, type SleepSession } from "@/lib/data/types";
import { addDays, eachDay } from "@/lib/dates";
import { mapFocusNotes, mapWeight } from "@/lib/google/mapping";

const TODAY = "2026-12-25"; // Freitag
const activity = (ago: number, type = "STRENGTH_TRAINING", minutes = 60): Activity =>
  ({ id: `a${ago}`, type, category: "other", localDate: addDays(TODAY, -ago), activeSeconds: minutes * 60 }) as Activity;
const strength = (days: Record<number, Focus | null>) =>
  toSessions(Object.keys(days).map((d) => activity(Number(d))), Object.fromEntries(Object.entries(days).flatMap(([d, f]) => (f ? [[`a${d}`, f]] : []))));

const history = (today: Partial<DailyMetrics>): DailyMetrics[] => [
  ...eachDay(addDays(TODAY, -28), addDays(TODAY, -1)).map((date, i) => ({ date, ...EMPTY_DAY, hrvMs: 50 + (i % 2 ? 3 : -3), restingHr: 55 + (i % 2 ? 1 : -1) })),
  { date: TODAY, ...EMPTY_DAY, ...today },
];
const night = (minutesAsleep: number) => new Map([[TODAY, { minutesAsleep } as SleepSession]]);

describe("Split", () => {
  it("zählt Alltagstypen nicht als Training", () => {
    expect([kindOf("WALKING"), kindOf("COOKING"), kindOf("RUNNING"), kindOf("STRENGTH_TRAINING")]).toEqual([null, null, "run", "strength"]);
  });
  it("erkennt den Split nur mit genug Zuordnungen", () => {
    expect(detectSplit([], TODAY)).toBeNull();
    expect(detectSplit(strength({ 1: "push", 3: "pull", 5: "legs" }), TODAY)?.name).toBe("Push / Pull / Beine");
    expect(detectSplit(strength({ 1: "upper", 3: "lower", 5: "upper" }), TODAY)?.name).toBe("Oberkörper / Unterkörper");
    expect(detectSplit(strength({ 1: null, 3: null, 5: "legs", 7: null }), TODAY)).toMatchObject({ name: "Krafttraining, Split noch offen", unlabeled: 3 });
  });
  it("liest Notizen nur bei eindeutigem Treffer", () => {
    expect(focusFromNotes("Push Tag, schwer")).toBe("push");
    expect(focusFromNotes("Beine")).toBe("legs");
    expect(focusFromNotes("Push und Pull")).toBeNull();
    expect(focusFromNotes("Pushups")).toBeNull();
    const point = (exerciseType: string) => ({ name: "users/1/dataTypes/exercise/dataPoints/9", exercise: { exerciseType, notes: "pull", interval: { startTime: "2026-12-01T10:00:00Z", endTime: "2026-12-01T11:00:00Z" } } });
    expect(mapFocusNotes([point("STRENGTH_TRAINING")])).toEqual([{ activity_id: "9", focus: "pull" }]);
    expect(mapFocusNotes([point("RUNNING")])).toEqual([]);
  });
  it("prüft den Wochenplan auch über das Wochenende hinweg", () => {
    expect(reviewPlan(PRESETS[2].plan)).toEqual([]);
    expect(reviewPlan(["legs", "rest", "push", "pull", "rest", "rest", "legs"]).join()).toContain("Beine: zwei Tage hintereinander");
    expect(reviewPlan(Array(7).fill("run")).join()).toContain("keinen Ruhetag");
    expect(parsePlan(["push"])).toBeNull();
    expect(parsePlan([...PRESETS[0].plan.slice(1), "x"])).toBeNull();
  });
});

describe("Erholung", () => {
  it("gibt ohne genug Erholungswerte keine Empfehlung", () => {
    expect(readiness([], new Map(), [], TODAY).level).toBe("unknown");
    expect(readiness([], night(480), [], TODAY).level).toBe("unknown");
  });
  it("zählt auffällige Zeichen", () => {
    expect(readiness(history({ hrvMs: 51, restingHr: 55 }), night(450), [], TODAY).level).toBe("go");
    expect(readiness(history({ hrvMs: 40, restingHr: 55 }), night(450), [], TODAY).level).toBe("easy");
    expect(readiness(history({ hrvMs: 40, restingHr: 62 }), night(450), [], TODAY).level).toBe("rest");
    expect(readiness(history({ hrvMs: 51, restingHr: 55 }), night(300), [], TODAY).signals[2].watch).toBe(true);
  });
  it("verschiebt eine Muskelgruppe ohne 48 Stunden Pause", () => {
    const muscles = muscleStatus(strength({ 1: "legs", 4: "push", 6: "pull" }), TODAY);
    expect(muscles.map((m) => m.ready)).toEqual([true, true, false]);
    const go = readiness(history({ hrvMs: 51, restingHr: 55 }), night(450), [], TODAY);
    expect(adviseToday(go, "legs", muscles, [])).toMatchObject({ title: "Beine verschieben", text: expect.stringContaining("Zug") });
    expect(adviseToday(go, "push", muscles, []).title).toBe("Bereit für Push");
    expect(adviseToday(go, null, muscleStatus(strength({ 3: "pull" }), TODAY), []).text).not.toContain("pausiert");
    const open = muscleStatus(strength({ 0: null, 4: "push" }), TODAY);
    expect(open[0]).toMatchObject({ ready: true, uncertain: true });
    expect(adviseToday(go, "push", open, []).text).toContain("Ordne zuerst");
    expect(muscleStatus([], TODAY)[0]).toMatchObject({ last: null, daysAgo: null });
  });
});

describe("Ernährung", () => {
  const profile: Profile = { ...EMPTY_PROFILE, birthDate: "1996-06-01", sex: "male", heightCm: 180, weightKg: 80, activityLevel: "medium" };
  const burn = { kcal: 2800, days: 20, training: null, rest: null };
  it("rechnet Alter und Ruheumsatz", () => {
    expect([ageOn("1996-12-25", TODAY), ageOn("1996-12-26", TODAY)]).toEqual([30, 29]);
    expect(restingEnergy({ weightKg: 80, heightCm: 180, age: 30, sex: "male" })).toBe(1780);
    expect(restingEnergy({ weightKg: 60, heightCm: 165, age: 30, sex: "female" })).toBe(1320.25);
  });
  it("nennt fehlende Angaben statt zu raten", () => {
    expect(nutritionPlan(EMPTY_PROFILE, null, 3, null, TODAY)).toEqual({ status: "missing", missing: ["birthDate", "heightCm", "weightKg", "burn"] });
    expect(nutritionPlan({ ...profile, activityLevel: null }, burn, 3, null, TODAY).status).toBe("ok");
  });
  it("begrenzt Defizit und Überschuss", () => {
    const of = (p: Partial<Profile>, kcal = 2800) => nutritionPlan({ ...profile, ...p }, { ...burn, kcal }, 3, null, TODAY);
    expect(of({})).toMatchObject({ target: 2800, protein: { min: 110, max: 160 } });
    expect(of({ goal: "lose" })).toMatchObject({ target: 2400 });
    expect(of({ goal: "lose" }, 4500)).toMatchObject({ target: 4000 });
    expect(of({ goal: "gain" }, 4500)).toMatchObject({ target: 4800 });
    const floor = of({ goal: "lose" }, 1900);
    expect(floor.status === "ok" && floor.target >= floor.resting).toBe(true);
  });
  it("schützt bei Untergewicht und unter 18", () => {
    expect(nutritionPlan({ ...profile, goal: "lose", weightKg: 55 }, burn, 3, null, TODAY)).toMatchObject({ applied: "maintain", target: 2800 });
    expect(nutritionPlan({ ...EMPTY_PROFILE, birthDate: "2009-01-01" }, burn, 3, null, TODAY)).toEqual({ status: "minor" });
  });
  it("misst Verbrauch und Gewichtsverlauf erst mit genug Daten", () => {
    const day = (ago: number, steps: number | null) => ({ date: addDays(TODAY, -ago), ...EMPTY_DAY, steps, caloriesKcal: 2500 });
    const days = Array.from({ length: 12 }, (_, i) => day(i, 5000));
    expect(measuredBurn(days, new Set(), TODAY)).toMatchObject({ kcal: 2500, days: 11, training: null, rest: 2500 });
    expect(measuredBurn(days.map((d) => ({ ...d, steps: null })), new Set(), TODAY)).toBeNull();
    const w = [21, 14, 7, 0].map((ago) => ({ date: addDays(TODAY, -ago), weightKg: 80 + ago / 14 }));
    expect(weightTrend(w, TODAY)).toBeCloseTo(-0.5);
    expect(weightTrend(w.slice(1), TODAY)).toBeNull();
    expect(mapWeight([{ civilStartTime: { date: { year: 2026, month: 12, day: 1 } }, weight: { weightGramsAvg: 75250 } }, { civilStartTime: { date: { year: 2026, month: 12, day: 2 } } }])).toEqual([{ date: "2026-12-01", weight_kg: 75.25 }]);
  });
});
