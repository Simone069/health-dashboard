import { BatteryMedium, Check, CircleHelp, Dumbbell, Moon, TriangleAlert, type LucideIcon } from "lucide-react";
import type { Level, Session, Signal } from "@/lib/coach/training";
import { FOCUS_LABELS, WEEKDAYS, type PlanDay } from "@/lib/coach/types";
import { addDays, weekStart } from "@/lib/dates";
import { formatMinutes, formatValue } from "@/lib/format";
import { Card } from "./ui";

export const LEVEL_ICON: Record<Level, LucideIcon> = { go: Dumbbell, easy: BatteryMedium, rest: Moon, unknown: CircleHelp };

const show = (s: Signal): string => {
  if (s.value === null) return "–";
  if (s.key === "hrv") return `${formatValue(s.value, "int")} ms`;
  if (s.key === "restingHr") return `${formatValue(s.value, "int")} bpm`;
  if (s.key === "streak") return formatValue(s.value, "int");
  return formatMinutes(s.value);
};

/**
 * Zeigt einen Wert im Verhältnis zum üblichen Bereich: Das helle Feld ist der Bereich, der Strich der Wert.
 * Die Aussage steht immer auch als Text daneben.
 */
export function RangeRow({ signal: s }: { signal: Signal }) {
  let gauge = null;
  if (s.value !== null && s.low !== null && s.high !== null) {
    const pad = (s.high - s.low) * 0.75 || 1;
    const from = Math.min(s.low - pad, s.value);
    const to = Math.max(s.high + pad, s.value);
    const at = (v: number) => ((v - from) / (to - from)) * 100;
    gauge = (
      <span className="relative block h-5" aria-hidden>
        <span className="absolute inset-x-0 top-2 h-1 rounded-full bg-raised" />
        <span className="absolute top-1 h-3 rounded-full bg-muted/45" style={{ left: `${at(s.low)}%`, width: `${at(s.high) - at(s.low)}%` }} />
        <span className={`absolute top-0 h-5 w-1 -translate-x-1/2 rounded-full ring-2 ring-surface ${s.watch ? "bg-warn" : "bg-ink"}`} style={{ left: `clamp(2px, ${at(s.value)}%, calc(100% - 2px))` }} />
      </span>
    );
  }
  return (
    <li className="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1.5 py-3 sm:grid-cols-[minmax(0,1fr)_minmax(7rem,1fr)_6rem]">
      <span className="min-w-0">
        <span className="block text-sm font-medium">{s.label}</span>
        <span className={`flex items-center gap-1.5 text-xs ${s.watch ? "text-warn" : "text-muted"}`}>
          {s.watch && <TriangleAlert size={13} className="shrink-0" aria-hidden />}
          {s.text}
        </span>
      </span>
      <span className="order-3 col-span-2 sm:order-none sm:col-span-1">{gauge}</span>
      <span className="text-right font-semibold tabular-nums">{show(s)}</span>
    </li>
  );
}

/** Die laufende Woche: Plan und erledigte Trainings pro Tag. */
export function WeekStrip({ plan, sessions, today }: { plan: PlanDay[] | null; sessions: Session[]; today: string }) {
  const monday = weekStart(today);
  return (
    <ol className="grid grid-cols-7 gap-1.5 sm:gap-2" aria-label="Diese Woche">
      {WEEKDAYS.map((name, i) => {
        const date = addDays(monday, i);
        const done = sessions.filter((s) => s.activity.localDate === date);
        const planned = plan?.[i] ?? null;
        const labels = [...new Set(done.map((s) => (s.focus ? FOCUS_LABELS[s.focus] : "Kraft")))];
        const isToday = date === today;
        const text = done.length ? labels.join(", ") : planned ? FOCUS_LABELS[planned] : "";
        const status = done.length ? "erledigt" : planned === "rest" ? "" : planned ? (date < today ? "nicht aufgezeichnet" : "geplant") : "kein Training";
        return (
          <li
            key={name}
            aria-current={isToday ? "date" : undefined}
            className={`flex min-w-0 flex-col items-center gap-2 rounded-xl px-0.5 py-3 text-center ${done.length ? "bg-raised" : "border border-dashed border-line"} ${isToday ? "ring-2 ring-ink" : ""}`}
          >
            <span className={`text-xs ${isToday ? "font-semibold text-ink" : "text-muted"}`}>
              <span aria-hidden>{name.slice(0, 2)}</span>
              <span className="sr-only">{name}{isToday ? ", heute" : ""}: </span>
            </span>
            <span className="flex h-5 items-center" aria-hidden>
              {done.length ? <Check size={18} className="text-good" /> : planned === "rest" ? <Moon size={16} className="text-faint" /> : planned ? <span className="size-2.5 rounded-full border-2 border-faint" /> : <span className="h-0.5 w-2.5 rounded bg-line" />}
            </span>
            <span className={`hidden w-full px-1 text-xs hyphens-auto sm:block ${done.length ? "text-ink" : "text-muted"}`} aria-hidden>{text || "–"}</span>
            <span className="sr-only">{text} {status}</span>
          </li>
        );
      })}
    </ol>
  );
}

export function SchemaHint() {
  return (
    <Card>
      <h2 className="font-semibold">Datenbank-Update nötig</h2>
      <p className="mt-2 max-w-prose text-sm text-muted">
        Für Profil, Trainingsplan und Gewicht fehlen drei Tabellen. Öffne in Supabase den <strong className="font-medium text-ink">SQL Editor</strong>, füge den Inhalt von{" "}
        <code className="break-all text-ink">supabase/migrations/20261225180000_training_and_nutrition.sql</code> ein und klicke auf{" "}
        <strong className="font-medium text-ink">Run</strong>. Lade danach diese Seite neu. Deine bisherigen Daten bleiben unverändert.
      </p>
    </Card>
  );
}

const ERRORS: Record<string, string> = {
  invalid: "Nicht gespeichert: Mindestens ein Wert ist ungültig. Prüfe deine Eingaben.",
  schema: "Nicht gespeichert: In Supabase fehlt das neueste Datenbank-Update.",
};

export function FormResult({ params }: { params: Record<string, string | string[] | undefined> }) {
  if (typeof params.error === "string")
    return <p role="alert" className="mb-4 rounded-2xl bg-bad/12 px-4 py-3 text-sm">{ERRORS[params.error] ?? ERRORS.invalid}</p>;
  if (params.notice === "saved") return <p role="status" className="mb-4 rounded-2xl bg-surface px-4 py-3 text-sm">Gespeichert.</p>;
  return null;
}

export function Sources({ items }: { items: { label: string; href: string }[] }) {
  return (
    <p className="mt-4 text-xs text-muted">
      Quellen:{" "}
      {items.map((s, i) => (
        <span key={s.href}>
          {i > 0 && ", "}
          <a href={s.href} target="_blank" rel="noreferrer" className="underline underline-offset-2 hover:text-ink">{s.label}</a>
        </span>
      ))}
    </p>
  );
}
