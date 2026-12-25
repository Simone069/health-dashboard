export type ValueFormat = "int" | "decimal1" | "hours" | "minutes" | "km" | "signed1";

const int = new Intl.NumberFormat("de-CH", { maximumFractionDigits: 0 });
const dec1 = new Intl.NumberFormat("de-CH", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/** Minuten → "7 h 32 min" */
export function formatMinutes(min: number): string {
  const total = Math.round(min);
  const h = Math.floor(total / 60);
  const m = total % 60;
  return h === 0 ? `${m} min` : `${h} h ${String(m).padStart(2, "0")} min`;
}

/** Werte kommen in der Grundeinheit: Minuten für "hours"/"minutes", Meter für "km". */
export function formatValue(value: number | null | undefined, format: ValueFormat): string {
  if (value === null || value === undefined) return "–";
  switch (format) {
    case "int":
      return int.format(value);
    case "decimal1":
      return dec1.format(value);
    case "signed1":
      return `${value > 0 ? "+" : value < 0 ? "−" : ""}${dec1.format(Math.abs(value))}`;
    case "hours":
      return formatMinutes(value);
    case "minutes":
      return `${int.format(value)} min`;
    case "km":
      return `${dec1.format(value / 1000)} km`;
  }
}

export function formatDay(date: string, style: "short" | "long" | "weekday" = "short"): string {
  const options: Intl.DateTimeFormatOptions =
    style === "long"
      ? { weekday: "long", day: "numeric", month: "long" }
      : style === "weekday"
        ? { weekday: "short", day: "numeric", month: "short" }
        : { day: "numeric", month: "short" };
  return new Intl.DateTimeFormat("de-CH", { ...options, timeZone: "UTC" }).format(
    new Date(`${date}T00:00:00Z`),
  );
}

export function formatTime(instant: string | number, timeZone: string): string {
  return new Intl.DateTimeFormat("de-CH", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(instant));
}

export function formatDateTime(instant: string, timeZone: string): string {
  return new Intl.DateTimeFormat("de-CH", {
    timeZone,
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(instant));
}

/** "Heute", "Gestern" oder Datum */
export function relativeDay(date: string, today: string, yesterday: string): string {
  if (date === today) return "Heute";
  if (date === yesterday) return "Gestern";
  return formatDay(date, "weekday");
}

/** Tempo passend zur Sportart; null, wenn Distanz oder Dauer fehlt. */
export function formatPace(
  category: string,
  distanceM: number | null,
  seconds: number | null,
): string | null {
  if (!distanceM || !seconds) return null;
  if (category === "bike") return `${dec1.format((distanceM / seconds) * 3.6)} km/h`;
  const per = category === "swim" ? 100 : 1000;
  const s = Math.round((seconds / distanceM) * per);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")} min/${per === 100 ? "100 m" : "km"}`;
}
