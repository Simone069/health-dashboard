import { durationMinutes, mean } from "@/lib/data/aggregate";
import { categorize } from "@/lib/data/categories";
import type { Activity, DailyMetrics, SleepSession } from "@/lib/data/types";
import { addDays, diffDays, eachDay } from "@/lib/dates";
import { FOCUS_LABELS, type Focus, type FocusLabels, type PlanDay } from "./types";

/* Zuordnung der offiziellen `Exercise.exerciseType`-Werte. Nicht aufgeführte Typen
   (z. B. WALKING, COOKING, SAUNA) zählen bewusst nicht als Training. */
const STRENGTH = new Set([
  "STRENGTH_TRAINING", "WEIGHTLIFTING", "WEIGHTS", "WEIGHT_MACHINES", "FREE_WEIGHTS", "FUNCTIONAL_STRENGTH_TRAINING",
  "POWERLIFTING", "OLYMPIC_WEIGHTLIFTING", "BODY_WEIGHT", "CALISTHENICS", "RESISTANCE_BANDS", "TRX", "ISOMETRIC_TRAINING",
  "SANDBAG_TRAINING", "CORE_TRAINING",
]);
const MOBILITY = new Set([
  "STRETCHING", "MOBILITY_TRAINING", "FOAM_ROLLING", "TAI_CHI", "PILATES", "MAT_PILATES", "PILATES_REFORMER", "CLUB_PILATES",
  "YOGA", "YOGA_AERIAL", "YOGA_ASHTANGA", "YOGA_BIKRAM", "YOGA_HATHA", "YOGA_KUNDALINI", "YOGA_POWER", "YOGA_RESTORATIVE",
  "YOGA_VINYASA", "YOGA_YIN",
]);
const CARDIO = new Set([
  "AEROBIC_WORKOUT", "CARDIO_WORKOUT", "INTERVAL_WORKOUT", "HIIT", "TABATA_WORKOUT", "CIRCUIT_TRAINING", "BOOTCAMP", "CROSSFIT",
  "CROSS_TRAINING", "F45_TRAINING", "ORANGETHEORY", "HYROX", "WORKOUT", "OUTDOOR_WORKOUT", "ELLIPTICAL", "STAIRCLIMBER",
  "STEP_TRAINING", "ROWING", "ROWING_MACHINE", "SKI_ERG", "JUMPING_ROPE", "RUCKING", "HIKING", "CROSS_COUNTRY_SKI", "SKIING",
  "DOWNHILL_SKI", "SNOWBOARDING", "TRIATHLON", "DUATHLON", "CLIMBING", "INDOOR_CLIMBING", "ROCK_CLIMBING", "BOULDERING",
  "SOCCER", "BASKETBALL", "HANDBALL", "VOLLEYBALL", "HOCKEY", "TENNIS", "PADEL", "SQUASH", "BADMINTON", "BOXING", "KICKBOXING",
  "MUAY_THAI", "MARTIAL_ARTS", "MIXED_MARTIAL_ARTS", "JUDO", "JIU_JITSU", "WRESTLING", "DANCE_CARDIO", "ZUMBA", "SPORT",
]);

export type Kind = "strength" | "run" | "bike" | "swim" | "cardio" | "mobility";
export type Session = { activity: Activity; kind: Kind; /** null: Krafteinheit ohne Angabe */ focus: Focus | null };

export function kindOf(type: string): Kind | null {
  const category = categorize(type);
  if (category !== "other") return category;
  return STRENGTH.has(type) ? "strength" : MOBILITY.has(type) ? "mobility" : CARDIO.has(type) ? "cardio" : null;
}

export function toSessions(activities: Activity[], labels: FocusLabels): Session[] {
  return activities.flatMap((activity) => {
    const kind = kindOf(activity.type);
    return kind ? [{ activity, kind, focus: kind === "strength" ? (labels[activity.id] ?? null) : kind }] : [];
  });
}

/** Liest einen Schwerpunkt aus der Notiz, die jemand in der Google-Health-App erfasst hat. Nur bei eindeutigem Treffer. */
export function focusFromNotes(notes: string | undefined): Focus | null {
  if (!notes) return null;
  const words: [Focus, RegExp][] = [
    ["push", /\bpush\b/i],
    ["pull", /\bpull\b/i],
    ["legs", /\b(legs?|leg ?day|beine?|beintag)\b/i],
    ["upper", /\b(upper|oberkörper)\b/i],
    ["lower", /\b(lower|unterkörper)\b/i],
    ["full", /\b(full ?body|ganzkörper)/i],
  ];
  const hits = words.filter(([, r]) => r.test(notes));
  return hits.length === 1 ? hits[0][0] : null;
}

export type Split = {
  name: string;
  detail: string;
  sessionsPerWeek: number;
  strengthPerWeek: number;
  restDaysPerWeek: number;
  unlabeled: number;
  counts: { label: string; perWeek: number }[];
};

export const SPLIT_DAYS = 28;

/** Erkennt aus den 28 Tagen vor heute, wie trainiert wurde. null: keine Trainings aufgezeichnet. */
export function detectSplit(sessions: Session[], today: string): Split | null {
  const from = addDays(today, -SPLIT_DAYS);
  const recent = sessions.filter((s) => s.activity.localDate >= from && s.activity.localDate < today);
  if (!recent.length) return null;
  const weeks = SPLIT_DAYS / 7;
  const strength = recent.filter((s) => s.kind === "strength");
  const labeled = strength.filter((s) => s.focus !== null);
  const endurance = recent.filter((s) => s.kind !== "strength" && s.kind !== "mobility");
  const has = (f: Focus) => labeled.some((s) => s.focus === f);

  let name: string;
  let detail: string;
  if (!strength.length) {
    name = endurance.length ? "Ausdauer" : "Mobilität";
    detail = "In den letzten 4 Wochen gab es kein aufgezeichnetes Krafttraining.";
  } else if (labeled.length < 3 || labeled.length < strength.length * 0.6) {
    name = "Krafttraining, Split noch offen";
    detail = "Google meldet nur «Krafttraining», keine Muskelgruppen. Ordne deine Einheiten unten zu, dann wird der Split erkannt.";
  } else {
    const upperLower = has("upper") && (has("lower") || has("legs"));
    const ppl = has("push") && has("pull") && (has("legs") || has("lower"));
    name = ppl && upperLower ? "Push / Pull / Beine + Oberkörper"
      : ppl ? "Push / Pull / Beine"
      : upperLower ? "Oberkörper / Unterkörper"
      : labeled.every((s) => s.focus === "full") ? "Ganzkörper"
      : has("push") && has("pull") ? "Push / Pull"
      : "Eigener Kraftsplit";
    detail = "Erkannt aus deinen zugeordneten Einheiten der letzten 4 Wochen.";
  }
  if (strength.length && endurance.length >= weeks) name += " + Ausdauer";

  const counts = new Map<string, number>();
  for (const s of recent) {
    const label = s.focus ? FOCUS_LABELS[s.focus] : "Kraft ohne Angabe";
    counts.set(label, (counts.get(label) ?? 0) + 1);
  }
  const trainedDays = new Set(recent.map((s) => s.activity.localDate)).size;
  return {
    name,
    detail,
    sessionsPerWeek: recent.length / weeks,
    strengthPerWeek: strength.length / weeks,
    restDaysPerWeek: (SPLIT_DAYS - trainedDays) / weeks,
    unlabeled: strength.length - labeled.length,
    counts: [...counts].map(([label, n]) => ({ label, perWeek: n / weeks })).sort((a, b) => b.perWeek - a.perWeek),
  };
}

export type Muscle = "push" | "pull" | "legs";
export const MUSCLES: { key: Muscle; label: string; detail: string }[] = [
  { key: "push", label: "Druck", detail: "Brust, Schultern, Trizeps" },
  { key: "pull", label: "Zug", detail: "Rücken, Bizeps" },
  { key: "legs", label: "Beine", detail: "Oberschenkel, Gesäss, Waden" },
];
const TRAINS: Partial<Record<PlanDay, Muscle[]>> = {
  push: ["push"],
  pull: ["pull"],
  legs: ["legs"],
  lower: ["legs"],
  upper: ["push", "pull"],
  full: ["push", "pull", "legs"],
};
export const musclesOf = (focus: PlanDay | null): Muscle[] => (focus ? (TRAINS[focus] ?? []) : []);

/** Faustregel aus den ACSM-Empfehlungen: 48 Stunden Pause für dieselbe Muskelgruppe. */
export const MUSCLE_REST_DAYS = 2;

export type MuscleStatus = { key: Muscle; label: string; detail: string; last: string | null; daysAgo: number | null; readyOn: string | null; ready: boolean; /** Eine frische Krafteinheit ohne Zuordnung könnte diese Gruppe belastet haben. */ uncertain: boolean };

export function muscleStatus(sessions: Session[], today: string): MuscleStatus[] {
  const open = sessions.some((s) => s.kind === "strength" && !s.focus && s.activity.localDate > addDays(today, -MUSCLE_REST_DAYS));
  return MUSCLES.map((m) => {
    const last = sessions
      .filter((s) => s.kind === "strength" && s.activity.localDate <= today && musclesOf(s.focus).includes(m.key))
      .map((s) => s.activity.localDate)
      .sort()
      .at(-1) ?? null;
    const readyOn = last && addDays(last, MUSCLE_REST_DAYS);
    const ready = !readyOn || readyOn <= today;
    return { ...m, last, daysAgo: last ? diffDays(last, today) : null, readyOn, ready, uncertain: ready && open };
  });
}

export type SignalKey = "hrv" | "restingHr" | "sleep" | "load" | "streak";
export type Signal = {
  key: SignalKey;
  label: string;
  value: number | null;
  /** üblicher Bereich */
  low: number | null;
  high: number | null;
  /** true: spricht für weniger Belastung */
  watch: boolean;
  text: string;
};
export type Level = "go" | "easy" | "rest" | "unknown";
export type Readiness = { level: Level; signals: Signal[] };

const BASELINE_DAYS = 28;
const MIN_BASELINE = 14;
const SHORT_SLEEP = 6 * 60;
const ENOUGH_SLEEP = 7 * 60;
const LOAD_FACTOR = 1.5;
const MAX_STREAK = 6;

function baseline(values: (number | null)[]) {
  const present = values.filter((v): v is number => v !== null);
  const avg = mean(present);
  if (avg === null || present.length < MIN_BASELINE) return null;
  const sd = Math.sqrt(present.reduce((a, v) => a + (v - avg) ** 2, 0) / (present.length - 1));
  return { low: avg - sd, high: avg + sd };
}

/**
 * Tagesempfehlung nach offenen Regeln, kein medizinischer Wert: Jedes auffällige Zeichen zählt gleich,
 * ab zwei wird ein Ruhetag empfohlen. Ohne mindestens zwei Erholungswerte gibt es keine Empfehlung.
 */
export function readiness(daily: DailyMetrics[], nights: Map<string, SleepSession>, sessions: Session[], today: string): Readiness {
  const yesterday = addDays(today, -1);
  const byDate = new Map(daily.map((d) => [d.date, d]));

  const personal = (key: "hrv" | "restingHr", label: string, pick: (d: DailyMetrics) => number | null, bad: "low" | "high"): Signal => {
    const of = (date: string) => { const d = byDate.get(date); return d ? pick(d) : null; };
    const date = of(today) !== null ? today : yesterday;
    const value = of(date);
    const range = baseline(eachDay(addDays(date, -BASELINE_DAYS), addDays(date, -1)).map(of));
    if (value === null || !range)
      return { key, label, value, low: null, high: null, watch: false, text: value === null ? "Kein aktueller Wert" : "Noch keine 14 Vergleichstage" };
    const watch = bad === "low" ? value < range.low : value > range.high;
    const text = value < range.low ? "Unter deinem üblichen Bereich" : value > range.high ? "Über deinem üblichen Bereich" : "In deinem üblichen Bereich";
    return { key, label, value, ...range, watch, text };
  };

  const slept = nights.get(today)?.minutesAsleep ?? null;
  const sleep: Signal = {
    key: "sleep", label: "Schlaf", value: slept, low: ENOUGH_SLEEP, high: 9 * 60, watch: slept !== null && slept < SHORT_SLEEP,
    text: slept === null ? "Letzte Nacht nicht aufgezeichnet" : slept < SHORT_SLEEP ? "Weniger als 6 Stunden" : slept < ENOUGH_SLEEP ? "Etwas unter 7 Stunden" : "Mindestens 7 Stunden",
  };

  const minutes = (from: string, to: string) =>
    sessions.filter((s) => s.activity.localDate >= from && s.activity.localDate <= to).reduce((a, s) => a + durationMinutes(s.activity), 0);
  const week = minutes(addDays(today, -7), yesterday);
  const usual = minutes(addDays(today, -35), addDays(today, -8)) / 4;
  const load: Signal = usual >= 60
    ? {
        key: "load", label: "Umfang 7 Tage", value: week, low: usual * 0.5, high: usual * LOAD_FACTOR, watch: week > usual * LOAD_FACTOR,
        text: week > usual * LOAD_FACTOR ? "Deutlich mehr als in den 4 Wochen davor" : week < usual * 0.5 ? "Weniger als üblich" : "Ähnlich wie in den 4 Wochen davor",
      }
    : { key: "load", label: "Umfang 7 Tage", value: week, low: null, high: null, watch: false, text: "Noch zu wenig Trainings zum Vergleichen" };

  const trained = new Set(sessions.filter((s) => s.kind !== "mobility").map((s) => s.activity.localDate));
  let days = 0;
  while (days < 30 && trained.has(addDays(yesterday, -days))) days++;
  const streak: Signal = {
    key: "streak", label: "Trainingstage am Stück", value: days, low: 0, high: MAX_STREAK - 1, watch: days >= MAX_STREAK,
    text: days === 0 ? "Gestern war trainingsfrei" : days >= MAX_STREAK ? "Zeit für einen freien Tag" : "Im Rahmen",
  };

  const signals = [
    personal("hrv", "HRV", (d) => d.hrvMs, "low"),
    personal("restingHr", "Ruhepuls", (d) => d.restingHr, "high"),
    sleep,
    load,
    streak,
  ];
  const recovery = [signals[0].low !== null, signals[1].low !== null, slept !== null].filter(Boolean).length;
  const watched = signals.filter((s) => s.watch).length;
  return { level: recovery < 2 ? "unknown" : watched >= 2 ? "rest" : watched === 1 ? "easy" : "go", signals };
}

export type Advice = { title: string; text: string };

/** Verbindet Erholung, Plan und Muskelpausen zu einer Empfehlung für heute. */
export function adviseToday(r: Readiness, planned: PlanDay | null, muscles: MuscleStatus[], doneToday: Session[]): Advice {
  const names = (keys: Muscle[]) => muscles.filter((m) => keys.includes(m.key)).map((m) => m.label).join(" und ");
  if (doneToday.some((s) => s.kind !== "mobility"))
    return { title: "Training erledigt", text: "Heute ist schon ein Training aufgezeichnet. Der Rest des Tages gehört der Erholung." };
  const reasons = r.signals.filter((s) => s.watch).map((s) => s.label);
  if (r.level === "rest")
    return { title: "Ruhetag empfohlen", text: `Mehrere Zeichen sprechen für eine Pause: ${reasons.join(", ")}. Ein Spaziergang oder Mobilität passt trotzdem.` };
  if (planned === "rest") return { title: "Geplanter Ruhetag", text: "Dein Plan sieht heute eine Pause vor." };
  if (r.level === "unknown")
    return {
      title: "Zu wenig Erholungsdaten",
      text: `Für eine Empfehlung braucht es zwei von drei Werten: HRV, Ruhepuls, Schlaf.${planned ? ` Geplant ist ${FOCUS_LABELS[planned]}.` : ""}`,
    };
  const tired = musclesOf(planned).filter((k) => !muscles.find((m) => m.key === k)!.ready);
  if (planned && tired.length) {
    const fresh = muscles.filter((m) => m.ready && !m.uncertain && m.last).sort((a, b) => b.daysAgo! - a.daysAgo!)[0];
    return {
      title: `${FOCUS_LABELS[planned]} verschieben`,
      text: `${names(tired)} hatte noch keine 48 Stunden Pause.${fresh ? ` Besser passt heute ${fresh.label} (${fresh.detail}).` : ""}`,
    };
  }
  // Vergleichen lässt sich erst, wenn jede Gruppe schon einmal zugeordnet wurde.
  const next = muscles.every((m) => m.last) ? muscles.filter((m) => m.ready && !m.uncertain).sort((a, b) => b.daysAgo! - a.daysAgo!)[0] : undefined;
  const open = musclesOf(planned).some((k) => muscles.find((m) => m.key === k)!.uncertain) ? " Ordne zuerst deine letzte Krafteinheit zu, damit die Pause stimmt." : "";
  const what = planned ? FOCUS_LABELS[planned] : next ? `${next.label} (${next.detail})` : null;
  if (r.level === "easy")
    return { title: planned ? `${FOCUS_LABELS[planned]}, aber locker` : "Locker trainieren", text: `Ein Zeichen fällt auf: ${reasons[0]}. Kürze Umfang oder Intensität.${!planned && what ? ` Am längsten pausiert hat ${what}.` : ""}${open}` };
  return {
    title: planned ? `Bereit für ${FOCUS_LABELS[planned]}` : "Bereit fürs Training",
    text: `Deine Werte sprechen nicht gegen ein normales Training.${!planned && what ? ` Am längsten pausiert hat ${what}.` : ""}${open}`,
  };
}

/** Prüft einen Wochenplan (Montag bis Sonntag, danach beginnt er von vorn). */
export function reviewPlan(plan: PlanDay[]): string[] {
  const hints: string[] = [];
  const rest = plan.filter((d) => d === "rest").length;
  if (rest === 0) hints.push("Der Plan hat keinen Ruhetag. Plane mindestens einen pro Woche ein.");
  const muscles = MUSCLES.map((m) => ({ ...m, days: plan.flatMap((d, i) => (musclesOf(d).includes(m.key) ? [i] : [])) }));
  if (muscles.some((m) => m.days.length)) {
    const close = muscles.filter((m) => m.days.some((i) => m.days.length > 1 && m.days.includes((i + 1) % 7)));
    if (close.length) hints.push(`${close.map((m) => m.label).join(" und ")}: zwei Tage hintereinander. Lege 48 Stunden dazwischen.`);
    const rare = muscles.filter((m) => m.days.length < 2);
    if (rare.length) hints.push(`${rare.map((m) => m.label).join(", ")}: weniger als zweimal pro Woche. Empfohlen sind mindestens 2 Tage pro Muskelgruppe.`);
  } else {
    hints.push("Der Plan enthält kein Krafttraining. Empfohlen sind mindestens 2 Tage pro Woche für alle grossen Muskelgruppen.");
  }
  return hints;
}

export const PRESETS: { name: string; plan: PlanDay[] }[] = [
  { name: "Ganzkörper, 3 Tage", plan: ["full", "rest", "full", "rest", "full", "rest", "rest"] },
  { name: "Ober-/Unterkörper, 4 Tage", plan: ["upper", "lower", "rest", "upper", "lower", "rest", "rest"] },
  { name: "Push / Pull / Beine, 6 Tage", plan: ["push", "pull", "legs", "push", "pull", "legs", "rest"] },
  { name: "Kraft + Ausdauer", plan: ["full", "run", "rest", "full", "bike", "rest", "rest"] },
];
