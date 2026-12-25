"use client";

import { useState } from "react";
import { PRESETS } from "@/lib/coach/training";
import { FOCUS_LABELS, FOCUSES, WEEKDAYS, type PlanDay } from "@/lib/coach/types";

/** Wochenplan bearbeiten. Eine Vorlage füllt die Felder nur aus, gespeichert wird erst mit dem Button. */
export function PlanForm({ plan, disabled }: { plan: PlanDay[] | null; disabled: boolean }) {
  const [days, setDays] = useState<PlanDay[]>(plan ?? PRESETS[0].plan);
  return (
    <form action="/api/profile" method="post">
      <input type="hidden" name="section" value="plan" />
      <fieldset disabled={disabled}>
        <legend className="sr-only">Wochenplan</legend>
        <p className="text-sm text-muted">Mit einer Vorlage beginnen</p>
        <div className="mt-2 flex flex-wrap gap-2">
          {PRESETS.map((p) => (
            <button key={p.name} type="button" className="btn" aria-pressed={p.plan.join() === days.join()} onClick={() => setDays(p.plan)}>{p.name}</button>
          ))}
        </div>
        <div className="mt-5 grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 md:grid-cols-4">
          {WEEKDAYS.map((name, i) => (
            <label key={name} className="text-sm text-muted">
              {name}
              <select name="day" className="field mt-1 w-full" value={days[i]} onChange={(e) => setDays(days.map((d, n) => (n === i ? (e.target.value as PlanDay) : d)))}>
                {[...FOCUSES, "rest" as const].map((f) => <option key={f} value={f}>{FOCUS_LABELS[f]}</option>)}
              </select>
            </label>
          ))}
        </div>
        <div className="mt-5 flex flex-wrap gap-2">
          <button type="submit" className="btn-primary">Plan speichern</button>
          {plan && <button type="submit" name="clear" value="1" className="btn">Plan entfernen</button>}
        </div>
      </fieldset>
    </form>
  );
}
