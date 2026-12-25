"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { FOCUS_LABELS, STRENGTH_FOCUSES, type Focus } from "@/lib/coach/types";

/** Schwerpunkt einer Krafteinheit; speichert sofort. */
export function FocusSelect({ activityId, focus, label, disabled }: { activityId: string; focus: Focus | null; label: string; disabled?: boolean }) {
  const router = useRouter();
  const [value, setValue] = useState<string>(focus ?? "");
  const [state, setState] = useState<{ busy: boolean; error?: string }>({ busy: false });

  async function save(next: string) {
    const previous = value;
    setValue(next);
    setState({ busy: true });
    try {
      const res = await fetch("/api/training/focus", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ activityId, focus: next || null }),
      });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? "Nicht gespeichert.");
      setState({ busy: false });
      router.refresh();
    } catch (e) {
      setValue(previous);
      setState({ busy: false, error: e instanceof TypeError ? "Server nicht erreichbar." : (e as Error).message });
    }
  }

  return (
    <div className="shrink-0 text-right">
      <select aria-label={label} className="field w-40" value={value} disabled={disabled || state.busy} onChange={(e) => void save(e.target.value)}>
        <option value="">Zuordnen</option>
        {STRENGTH_FOCUSES.map((f) => <option key={f} value={f}>{FOCUS_LABELS[f]}</option>)}
      </select>
      <p role="status" className="mt-1 text-xs text-bad empty:hidden">{state.error}</p>
    </div>
  );
}
